"use server";

import { z } from "zod";
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/server";
import { SketchRepository } from "@/lib/supabase/repository";
import { EmailOutboxWorker } from "@/lib/email/worker";
import { ActionResult } from "@/app/actions/event-actions";
import { AwardTier, CertificateRecord } from "@/types";

const AWARD_DEFAULT_LABELS: Record<AwardTier, string> = {
  winner_1st: "1st Place Winner",
  winner_2nd: "2nd Place — First Runner-Up",
  winner_3rd: "3rd Place — Second Runner-Up",
  special_mention: "Special Mention Award",
  custom: "Special Recognition Award",
};

const AssignParticipantAwardSchema = z.object({
  participantId: z.string().min(1),
  eventId: z.string().optional(),
  awardTier: z
    .enum(["winner_1st", "winner_2nd", "winner_3rd", "special_mention", "custom"])
    .nullable(),
  awardLabel: z.string().max(100).optional().nullable(),
});

const AssignTeamAwardSchema = z.object({
  teamId: z.string().min(1),
  eventId: z.string().optional(),
  awardTier: z
    .enum(["winner_1st", "winner_2nd", "winner_3rd", "special_mention", "custom"])
    .nullable(),
  awardLabel: z.string().max(100).optional().nullable(),
});

const IssueWinnerCertificatesSchema = z.object({
  eventId: z.string().optional(),
});

export async function assignParticipantAwardAction(
  rawData: unknown
): Promise<ActionResult<{ participantId: string; awardTier: AwardTier | null; awardLabel: string | null }>> {
  try {
    const session = await verifyAdminSession();
    if (!session.isAuthenticated || !session.user) {
      return { success: false, error: "UNAUTHORIZED", message: "Admin sign-in required." };
    }
    if (!hasPermission(session.user.role, "certificates:issue")) {
      return { success: false, error: "FORBIDDEN", message: "Permission denied." };
    }

    const parsed = AssignParticipantAwardSchema.safeParse(rawData);
    if (!parsed.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parsed.error.issues[0]?.message || "Invalid award parameters.",
      };
    }

    const { participantId, eventId, awardTier, awardLabel } = parsed.data;
    const resolvedLabel = awardTier
      ? (awardLabel && awardLabel.trim()) || AWARD_DEFAULT_LABELS[awardTier]
      : null;

    if (SketchRepository.isPreview()) {
      return {
        success: true,
        data: { participantId, awardTier, awardLabel: resolvedLabel },
        message: resolvedLabel ? `[Preview] Assigned "${resolvedLabel}".` : "[Preview] Cleared award.",
      };
    }

    const db = await createAdminClient();
    if (!db) {
      return { success: false, error: "DB_UNAVAILABLE", message: "Database client unavailable." };
    }

    // Enforce check-in prerequisite before assigning a winner award (clearing an award is always allowed)
    if (awardTier) {
      const { data: regRow, error: regFetchErr } = await (db as any)
        .from("registrations")
        .select("id, status, attendance_status")
        .eq("id", participantId)
        .maybeSingle();

      if (regFetchErr || !regRow) {
        return { success: false, error: "NOT_FOUND", message: "Participant registration not found." };
      }
      if (regRow.status === "cancelled") {
        return {
          success: false,
          error: "INVALID_STATE",
          message: "Cancelled registrations cannot be assigned an award.",
        };
      }
      if (regRow.attendance_status !== "checked_in") {
        return {
          success: false,
          error: "NOT_CHECKED_IN",
          message: "Only checked-in attendees can be marked as winners. Check in this participant first.",
        };
      }
    }

    const { error } = await (db as any)
      .from("registrations")
      .update({
        award_tier: awardTier,
        award_label: resolvedLabel,
        updated_at: new Date().toISOString(),
      })
      .eq("id", participantId);

    if (error) {
      if (error.message?.includes("award_tier") || error.code === "42703") {
        return {
          success: false,
          error: "MIGRATION_REQUIRED",
          message: "Please run migration 00013_winners_and_awards.sql in Supabase SQL Editor first.",
        };
      }
      throw new Error(error.message);
    }

    revalidatePath("/participants");
    revalidatePath("/certificates");
    if (eventId) revalidatePath(`/events/${eventId}`);

    return {
      success: true,
      data: { participantId, awardTier, awardLabel: resolvedLabel },
      message: resolvedLabel ? `Awarded "${resolvedLabel}".` : "Award cleared.",
    };
  } catch (err: any) {
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: err?.message || "Failed to assign participant award.",
    };
  }
}

export async function assignTeamAwardAction(
  rawData: unknown
): Promise<ActionResult<{ teamId: string; awardTier: AwardTier | null; awardLabel: string | null }>> {
  try {
    const session = await verifyAdminSession();
    if (!session.isAuthenticated || !session.user) {
      return { success: false, error: "UNAUTHORIZED", message: "Admin sign-in required." };
    }
    if (!hasPermission(session.user.role, "certificates:issue")) {
      return { success: false, error: "FORBIDDEN", message: "Permission denied." };
    }

    const parsed = AssignTeamAwardSchema.safeParse(rawData);
    if (!parsed.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parsed.error.issues[0]?.message || "Invalid team award parameters.",
      };
    }

    const { teamId, eventId, awardTier, awardLabel } = parsed.data;
    const resolvedLabel = awardTier
      ? (awardLabel && awardLabel.trim()) || AWARD_DEFAULT_LABELS[awardTier]
      : null;

    if (SketchRepository.isPreview()) {
      return {
        success: true,
        data: { teamId, awardTier, awardLabel: resolvedLabel },
        message: resolvedLabel
          ? `[Preview] Awarded team "${resolvedLabel}".`
          : "[Preview] Cleared team award.",
      };
    }

    const db = await createAdminClient();
    if (!db) {
      return { success: false, error: "DB_UNAVAILABLE", message: "Database client unavailable." };
    }

    const now = new Date().toISOString();

    if (awardTier) {
      const { data: checkedInMembers } = await (db as any)
        .from("registrations")
        .select("id")
        .eq("team_id", teamId)
        .eq("attendance_status", "checked_in")
        .neq("status", "cancelled");

      if (!checkedInMembers || checkedInMembers.length === 0) {
        return {
          success: false,
          error: "NOT_CHECKED_IN",
          message: "At least one team member must be checked in before assigning a team award.",
        };
      }
    }

    const { error: teamErr } = await (db as any)
      .from("teams")
      .update({
        award_tier: awardTier,
        award_label: resolvedLabel,
        updated_at: now,
      })
      .eq("id", teamId);

    if (teamErr) {
      if (teamErr.message?.includes("award_tier") || teamErr.code === "42703") {
        return {
          success: false,
          error: "MIGRATION_REQUIRED",
          message: "Please run migration 00013_winners_and_awards.sql in Supabase SQL Editor first.",
        };
      }
      throw new Error(teamErr.message);
    }

    // Cascade award to checked-in registrations belonging to this team (or clear all on removal)
    let memberUpdate = (db as any)
      .from("registrations")
      .update({
        award_tier: awardTier,
        award_label: resolvedLabel,
        updated_at: now,
      })
      .eq("team_id", teamId);

    if (awardTier) {
      memberUpdate = memberUpdate.eq("attendance_status", "checked_in");
    }
    await memberUpdate;

    revalidatePath("/teams");
    revalidatePath("/participants");
    revalidatePath("/certificates");
    if (eventId) revalidatePath(`/events/${eventId}`);

    return {
      success: true,
      data: { teamId, awardTier, awardLabel: resolvedLabel },
      message: resolvedLabel
        ? `Team awarded "${resolvedLabel}" (applied to all roster members).`
        : "Team award cleared.",
    };
  } catch (err: any) {
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: err?.message || "Failed to assign team award.",
    };
  }
}

export async function issueWinnerCertificatesAction(
  rawData: unknown
): Promise<ActionResult<{ issuedCount: number; certificates: CertificateRecord[] }>> {
  try {
    const session = await verifyAdminSession();
    if (!session.isAuthenticated || !session.user) {
      return { success: false, error: "UNAUTHORIZED", message: "Admin sign-in required." };
    }
    if (!hasPermission(session.user.role, "certificates:issue")) {
      return { success: false, error: "FORBIDDEN", message: "Permission denied." };
    }

    const parsed = IssueWinnerCertificatesSchema.safeParse(rawData || {});
    if (!parsed.success) {
      return { success: false, error: "VALIDATION_FAILED", message: "Invalid parameters." };
    }

    const { eventId } = parsed.data;
    if (SketchRepository.isPreview()) {
      return {
        success: true,
        data: { issuedCount: 0, certificates: [] },
        message: "[Preview] Winner certificates require live database mode.",
      };
    }

    const db = await createAdminClient();
    if (!db) {
      return { success: false, error: "DB_UNAVAILABLE", message: "Database client unavailable." };
    }

    let regQuery = (db as any)
      .from("registrations")
      .select("id, event_id, attendee_name, email, award_tier, award_label, events(title)")
      .not("award_tier", "is", null)
      .eq("attendance_status", "checked_in")
      .neq("status", "cancelled");

    if (eventId && eventId !== "all") {
      regQuery = regQuery.eq("event_id", eventId);
    }

    const { data: awardedRegs, error: regErr } = await regQuery;
    if (regErr) {
      if (regErr.message?.includes("award_tier") || regErr.code === "42703") {
        return {
          success: false,
          error: "MIGRATION_REQUIRED",
          message: "Please run migration 00013_winners_and_awards.sql in Supabase SQL Editor first.",
        };
      }
      throw new Error(regErr.message);
    }

    if (!awardedRegs || awardedRegs.length === 0) {
      return {
        success: true,
        data: { issuedCount: 0, certificates: [] },
        message: "No awarded winners found for this scope. Tag winners in Participants or Teams first.",
      };
    }

    const eventIds = Array.from(new Set(awardedRegs.map((r: any) => r.event_id)));
    const { data: existingWinnerCerts } = await (db as any)
      .from("certificates")
      .select("event_id, recipient_email, certificate_type")
      .in("event_id", eventIds)
      .eq("certificate_type", "winner");

    const existingKeys = new Set(
      (existingWinnerCerts || []).map(
        (c: any) => `${c.event_id}::${String(c.recipient_email || "").toLowerCase()}`
      )
    );

    const issuedRecords: CertificateRecord[] = [];
    const now = new Date().toISOString();

    for (const reg of awardedRegs) {
      const key = `${reg.event_id}::${String(reg.email || "").toLowerCase()}`;
      if (existingKeys.has(key)) continue;

      const certNum = `WIN-${new Date().getFullYear()}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;
      const awardTitle =
        reg.award_label ||
        AWARD_DEFAULT_LABELS[reg.award_tier as AwardTier] ||
        "Winner";
      const eventTitle = reg.events?.title || "SketchHUB Event";

      const { data: inserted, error: insErr } = await (db as any)
        .from("certificates")
        .insert({
          event_id: reg.event_id,
          registration_id: reg.id,
          recipient_name: reg.attendee_name,
          recipient_email: reg.email,
          certificate_number: certNum,
          certificate_type: "winner",
          award_title: awardTitle,
          status: "issued",
          issued_at: now,
        })
        .select("*")
        .single();

      if (insErr) {
        console.warn("[issueWinnerCertificatesAction] Insert skipped:", insErr.message);
        continue;
      }

      // Enqueue winner certificate email with gold PDF attachment
      await (db as any).from("communications_outbox").insert({
        event_id: reg.event_id,
        recipient_email: reg.email,
        recipient_name: reg.attendee_name,
        email_type: "certificate",
        subject: `Congratulations! Your ${awardTitle} Certificate — ${eventTitle}`,
        payload: {
          certificate_number: certNum,
          event_title: eventTitle,
          issued_at: now,
          certificate_type: "winner",
          award_title: awardTitle,
        },
        status: "queued",
        idempotency_key: `winner-cert:${reg.event_id}:${String(reg.email).toLowerCase()}:${certNum}`,
      });

      issuedRecords.push({
        id: inserted.id,
        eventId: inserted.event_id,
        eventTitle,
        recipientName: inserted.recipient_name,
        recipientEmail: inserted.recipient_email,
        certificateNumber: inserted.certificate_number,
        issuedAt: inserted.issued_at,
        status: "issued",
        certificateType: "winner",
        awardTitle,
      });
    }

    if (issuedRecords.length > 0 && process.env.NODE_ENV !== "test") {
      try {
        const worker = new EmailOutboxWorker();
        await worker.processBatch(Math.max(issuedRecords.length, 10));
      } catch (workerErr: any) {
        console.warn("[issueWinnerCertificatesAction] Immediate email dispatch error:", workerErr?.message);
      }
    }

    revalidatePath("/certificates");
    revalidatePath("/communications");

    return {
      success: true,
      data: { issuedCount: issuedRecords.length, certificates: issuedRecords },
      message:
        issuedRecords.length > 0
          ? `Issued ${issuedRecords.length} official Winner certificate(s) and dispatched PDF emails.`
          : "All awarded winners already have Winner certificates issued.",
    };
  } catch (err: any) {
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: err?.message || "Failed to issue winner certificates.",
    };
  }
}
