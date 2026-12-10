"use server";

import { z } from "zod";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isValidUuid } from "@/lib/validations/identifiers";
import { SketchRepository } from "@/lib/supabase/repository";
import { ActionResult } from "@/app/actions/event-actions";

const ExportDataSchema = z.object({
  dataset: z.enum(["attendance", "participants", "teams", "certificates", "audit"]),
  eventId: z.string().trim().optional(),
});

export type ExportDataInput = z.infer<typeof ExportDataSchema>;

async function logExportAuditSafely(params: {
  actorId?: string;
  actorName: string;
  actorEmail: string;
  action: string;
  target: string;
  details: Record<string, unknown>;
}) {
  try {
    await SketchRepository.logAudit(params);
  } catch (err) {
    console.warn("[exportRosterDataAction] Audit log write skipped:", err);
  }
}

/**
 * Server Action: Fetch authoritative export records for admin reports
 *
 * Enforces authenticated admin session, RBAC export/audit permissions,
 * and server-side event scope validation.
 */
export async function exportRosterDataAction(
  rawData: unknown
): Promise<ActionResult<{ dataset: string; records: Record<string, unknown>[] }>> {
  try {
    const session = await verifyAdminSession();
    if (!session.isAuthenticated || !session.user) {
      return {
        success: false,
        error: "UNAUTHORIZED",
        message: "You must be signed in as an administrator to export event records.",
      };
    }

    if (!session.isAdmin) {
      return {
        success: false,
        error: "FORBIDDEN",
        message: "Administrator privileges are required to export event records.",
      };
    }

    const parseResult = ExportDataSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid export parameters.",
      };
    }

    const { dataset, eventId } = parseResult.data;
    const scopedEventId = eventId && eventId !== "all" ? eventId : undefined;

    if (!hasPermission(session.user.role, "exports:download")) {
      await logExportAuditSafely({
        actorId: session.user.id,
        actorName: session.user.name,
        actorEmail: session.user.email,
        action: "EXPORT_UNAUTHORIZED_ATTEMPT",
        target: dataset,
        details: {
          dataset,
          eventId: scopedEventId || "all",
          role: session.user.role,
          missingPermission: "exports:download",
        },
      });
      return {
        success: false,
        error: "FORBIDDEN",
        message: `Role "${session.user.role}" does not have permission to download data exports.`,
      };
    }

    if (dataset === "audit" && !hasPermission(session.user.role, "audit:view")) {
      await logExportAuditSafely({
        actorId: session.user.id,
        actorName: session.user.name,
        actorEmail: session.user.email,
        action: "EXPORT_UNAUTHORIZED_ATTEMPT",
        target: "audit",
        details: {
          dataset,
          eventId: scopedEventId || "all",
          role: session.user.role,
          missingPermission: "audit:view",
        },
      });
      return {
        success: false,
        error: "FORBIDDEN",
        message: "Audit log exports require audit:view permission.",
      };
    }

    if (scopedEventId) {
      if (!SketchRepository.isPreview() && !isValidUuid(scopedEventId)) {
        return {
          success: false,
          error: "VALIDATION_FAILED",
          message: "Invalid event ID format for export scope.",
        };
      }

      const targetEvent = await SketchRepository.getEventById(scopedEventId);
      if (!targetEvent) {
        return {
          success: false,
          error: "EVENT_NOT_FOUND",
          message: "The specified event scope does not exist.",
        };
      }
    }

    let records: Record<string, unknown>[] = [];

    switch (dataset) {
      case "attendance":
      case "participants": {
        const participants = await SketchRepository.listParticipants({ eventId: scopedEventId });
        records = participants.map((p) => ({
          registrationId: p.registrationId,
          name: p.name,
          email: p.email,
          phone: p.phone || "",
          eventId: p.eventId,
          eventTitle: p.eventTitle,
          department: p.department || "",
          year: p.year || "",
          teamName: p.teamName || "",
          status: p.status,
          attendanceStatus: p.attendanceStatus,
          checkedInAt: p.checkedInAt || "",
          qrCredentialId: p.qrCredentialId,
        }));
        break;
      }
      case "teams": {
        const teams = await SketchRepository.listTeams({ eventId: scopedEventId });
        records = teams.map((t) => ({
          id: t.id,
          name: t.name,
          eventId: t.eventId,
          eventTitle: t.eventTitle,
          captainName: t.captainName,
          captainEmail: t.captainEmail,
          memberCount: t.memberCount,
          maxMembers: t.maxMembers,
          status: t.status,
          registeredAt: t.registeredAt,
        }));
        break;
      }
      case "certificates": {
        const certs = await SketchRepository.listCertificates(scopedEventId);
        records = certs.map((c) => ({
          certificateNumber: c.certificateNumber,
          recipientName: c.recipientName,
          recipientEmail: c.recipientEmail,
          eventTitle: c.eventTitle,
          issuedAt: c.issuedAt,
          status: c.status,
        }));
        break;
      }
      case "audit": {
        const logs = await SketchRepository.listAuditLogs({ limit: 500 });
        records = logs.map((l) => ({
          id: l.id,
          actorName: l.actorName,
          actorEmail: l.actorEmail,
          action: l.action,
          target: l.target,
          timestamp: l.timestamp,
          details: l.details,
        }));
        break;
      }
    }

    await logExportAuditSafely({
      actorId: session.user.id,
      actorName: session.user.name,
      actorEmail: session.user.email,
      action: "DATA_EXPORTED",
      target: `${dataset}:${scopedEventId || "all"}`,
      details: {
        dataset,
        eventId: scopedEventId || "all",
        recordCount: records.length,
      },
    });

    return {
      success: true,
      data: {
        dataset,
        records,
      },
      message: `Export prepared with ${records.length} records.`,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    console.error("[exportRosterDataAction] Failed:", { message: errorMessage });

    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: "An unexpected error occurred while preparing export.",
    };
  }
}
