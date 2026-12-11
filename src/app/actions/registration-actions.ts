"use server";

import crypto from "crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { SketchRepository } from "@/lib/supabase/repository";
import {
  getStoredEvents,
  getStoredSubmissions,
  saveSubmission,
  saveStoredPreviewTicket,
  getStoredPreviewTicketByRegistration,
} from "@/lib/registration-store";
import { RegistrationSubmission } from "@/types";
import { RegistrationMode } from "@/types/database";
import { generateTicketBearerToken } from "@/lib/ticket/rotating-qr";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { buildSignedQrUrl } from "@/lib/qr/sign-qr-url";
import { EmailOutboxWorker } from "@/lib/email/worker";
import { getAppEnv } from "@/lib/env";
import { isValidUuid } from "@/lib/validations/identifiers";

/**
 * Standard Result Type for Server Actions
 */
export type ActionResult<T = unknown> =
  | { success: true; data: T; message?: string }
  | { success: false; error: string; message: string; details?: Record<string, string[]>; data?: any };

import {
  RegisterForEventInputSchema,
  type RegisterForEventInput,
  type RegistrationPassData,
} from "@/lib/validations/registration-schemas";

export type { RegistrationPassData, RegisterForEventInput };

const SAFE_BUSINESS_ERRORS: Record<string, string> = {
  EVENT_NOT_FOUND: "Event does not exist.",
  EVENT_NOT_ACTIVE: "This event is not accepting registrations.",
  REGISTRATION_CLOSED: "Registration for this event is closed or full.",
  EVENT_ENDED: "Registration has concluded for this event.",
  TEAMS_NOT_ALLOWED: "This event does not permit team registrations.",
  TEAM_TOO_SMALL: "Team size is below the minimum required.",
  TEAM_TOO_LARGE: "Team size exceeds the maximum allowed.",
  CAPACITY_EXCEEDED: "Not enough capacity remaining for this registration.",
  ALREADY_REGISTERED: "You are already registered for this event.",
  DUPLICATE_TEAM_EMAIL: "Duplicate email address detected within team registration.",
  MEMBER_ALREADY_REGISTERED: "One or more team members are already registered for this event.",
  TEAM_NAME_REQUIRED: "Team name is required.",
  EVENT_MISMATCH: "Event identifier does not match the requested event slug.",
  VALIDATION_FAILED: "Invalid registration information.",
  INVALID_EVENT_ID: "Invalid event ID format.",
};

/**
 * Server Action: Register a participant or team for an event
 *
 * Implements atomic persistence against database procedure `register_for_event()`
 * in production mode, with seamless preview fallback for local development.
 */
export async function registerForEventAction(
  rawData: unknown
): Promise<ActionResult<RegistrationPassData>> {
  try {
    // 1. Validate payload schema
    const parseResult = RegisterForEventInputSchema.safeParse(rawData);
    if (!parseResult.success) {
      const fieldErrors: Record<string, string[]> = {};
      parseResult.error.issues.forEach((issue) => {
        const path = issue.path.join(".") || "form";
        if (!fieldErrors[path]) fieldErrors[path] = [];
        fieldErrors[path].push(issue.message);
      });
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid registration information.",
        details: fieldErrors,
      };
    }

    const data = parseResult.data;
    const normalizedEmail = data.email.trim().toLowerCase();
    const mappedTeamMembers = data.teamMembers.map((m) => ({
      name: m.name,
      email: m.email.trim().toLowerCase(),
      phone: m.phone || undefined,
      department: m.department || undefined,
      role: m.role || undefined,
    }));

    // 2. Validate team rules if team mode selected
    if (data.mode === "team") {
      if (!data.teamName || !data.teamName.trim()) {
        return {
          success: false,
          error: "TEAM_NAME_REQUIRED",
          message: "Team name is required.",
        };
      }

      // Check captain email is not duplicated in team members
      for (const member of data.teamMembers) {
        if (member.email.trim().toLowerCase() === normalizedEmail) {
          return {
            success: false,
            error: "DUPLICATE_TEAM_EMAIL",
            message: "Captain email cannot also be listed as a team member.",
          };
        }
      }

      // Check unique emails among team members
      const memberEmails = data.teamMembers.map((m) => m.email.trim().toLowerCase());
      if (new Set(memberEmails).size !== memberEmails.length) {
        return {
          success: false,
          error: "DUPLICATE_TEAM_EMAIL",
          message: "Team members cannot share the same email address.",
        };
      }
    }

    // -------------------------------------------------------------------------
    // PREVIEW MODE BRANCH (Local storage & memory resilience)
    // -------------------------------------------------------------------------
    if (SketchRepository.isPreview()) {
      const allEvents = getStoredEvents();

      // Enforce event ID / slug consistency if both provided
      if (data.slug && data.eventId) {
        const byId = allEvents.find((e) => e.id === data.eventId);
        const bySlug = allEvents.find((e) => e.slug === data.slug);
        if (byId && bySlug && byId.id !== bySlug.id) {
          return {
            success: false,
            error: "EVENT_MISMATCH",
            message: "Event identifier does not match the requested event slug.",
          };
        }
      }

      const event = allEvents.find(
        (e) => e.id === data.eventId || (data.slug && e.slug === data.slug)
      );

      if (!event) {
        return {
          success: false,
          error: "EVENT_NOT_FOUND",
          message: "Event does not exist.",
        };
      }

      // Lifecycle check
      if (event.lifecycle !== "published" && event.lifecycle !== "live") {
        return {
          success: false,
          error: "EVENT_NOT_ACTIVE",
          message: "This event is not accepting registrations.",
        };
      }

      // Registration state check
      if (event.registrationState !== "open") {
        return {
          success: false,
          error: "REGISTRATION_CLOSED",
          message: "Registration for this event is closed or full.",
        };
      }

      // Deadline check
      if (new Date() >= new Date(event.endDate)) {
        return {
          success: false,
          error: "EVENT_ENDED",
          message: "Registration has concluded for this event.",
        };
      }

      // Team constraints
      if (data.mode === "team") {
        if (!event.hasTeams) {
          return {
            success: false,
            error: "TEAMS_NOT_ALLOWED",
            message: "This event does not permit team registrations.",
          };
        }

        const totalTeamCount = 1 + data.teamMembers.length;
        if (event.minTeamSize && totalTeamCount < event.minTeamSize) {
          return {
            success: false,
            error: "TEAM_TOO_SMALL",
            message: `Team size is below the minimum required (${event.minTeamSize}).`,
          };
        }
        if (event.maxTeamSize && totalTeamCount > event.maxTeamSize) {
          return {
            success: false,
            error: "TEAM_TOO_LARGE",
            message: `Team size exceeds the maximum allowed (${event.maxTeamSize}).`,
          };
        }
      }

      // Capacity check
      const countToAdd = data.mode === "team" ? 1 + data.teamMembers.length : 1;
      if ((event.registeredCount + countToAdd) > event.capacity) {
        return {
          success: false,
          error: "CAPACITY_EXCEEDED",
          message: "Not enough capacity remaining for this registration.",
        };
      }

      // Duplicate registration checks against preview store:
      // Support registering multiple students using the same email address when allowSharedEmail is true.
      // Always block when the exact same attendee is already registered under this email (accidental duplicate prevention).
      const storedSubmissions = getStoredSubmissions(event.id);
      const existingStudentSubmission = storedSubmissions.find(
        (s) =>
          s.eventId === event.id &&
          s.email.trim().toLowerCase() === normalizedEmail &&
          s.attendeeName.trim().toLowerCase() === data.attendeeName.trim().toLowerCase() &&
          s.status !== "cancelled"
      );

      if (existingStudentSubmission) {
        const existingTicket = getStoredPreviewTicketByRegistration(
          existingStudentSubmission.registrationId
        );
        return {
          success: false,
          error: "ALREADY_REGISTERED",
          message: "You are already registered for this event.",
          data: {
            registrationId: existingStudentSubmission.registrationId,
            qrCredentialId: existingStudentSubmission.qrCredentialId,
            attendeeName: existingStudentSubmission.attendeeName,
            email: normalizedEmail,
            teamName: existingStudentSubmission.teamName,
            eventTitle: event.title,
            registeredAt: existingStudentSubmission.submittedAt,
            ticketNumber: existingTicket?.ticketNumber,
            liveTicketUrl: existingTicket?.liveTicketUrl,
            isExisting: true,
          },
        };
      }

      // If email exists for another student and allowSharedEmail is not requested:
      // Return existing registration info to allow starting another student's registration
      const existingEmailSubmission = storedSubmissions.find(
        (s) =>
          s.eventId === event.id &&
          s.email.trim().toLowerCase() === normalizedEmail &&
          s.status !== "cancelled"
      );

      if (existingEmailSubmission && !data.allowSharedEmail) {
        const existingTicket = getStoredPreviewTicketByRegistration(
          existingEmailSubmission.registrationId
        );
        return {
          success: false,
          error: "ALREADY_REGISTERED",
          message: "You are already registered for this event.",
          data: {
            registrationId: existingEmailSubmission.registrationId,
            qrCredentialId: existingEmailSubmission.qrCredentialId,
            attendeeName: existingEmailSubmission.attendeeName,
            email: normalizedEmail,
            teamName: existingEmailSubmission.teamName,
            eventTitle: event.title,
            registeredAt: existingEmailSubmission.submittedAt,
            ticketNumber: existingTicket?.ticketNumber,
            liveTicketUrl: existingTicket?.liveTicketUrl,
            isExisting: true,
          },
        };
      }

      if (data.mode === "team") {
        for (const member of data.teamMembers) {
          const mEmail = member.email.trim().toLowerCase();
          const mName = member.name.trim().toLowerCase();
          if (
            storedSubmissions.some(
              (s) =>
                s.email.trim().toLowerCase() === mEmail &&
                s.attendeeName.trim().toLowerCase() === mName &&
                s.status !== "cancelled"
            )
          ) {
            return {
              success: false,
              error: "MEMBER_ALREADY_REGISTERED",
              message: `Team member ${member.name} (${member.email}) is already registered for this event.`,
            };
          }
        }
      }

      const generatedRegId = `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const generatedCredHash = `qr_cred_${Math.random().toString(36).substring(2, 10)}`;
      const submittedAt = new Date().toISOString();

      const submissionRecord: RegistrationSubmission = {
        id: `sub-${Date.now().toString(36)}`,
        registrationId: generatedRegId,
        eventId: event.id,
        eventTitle: event.title,
        submittedAt,
        mode: data.mode,
        status: "registered",
        attendeeName: data.attendeeName,
        email: normalizedEmail,
        phone: data.phone || undefined,
        department: data.department || undefined,
        year: data.year || undefined,
        teamName: data.mode === "team" ? data.teamName || undefined : undefined,
        teamMembers: mappedTeamMembers.length > 0 ? mappedTeamMembers : undefined,
        answers: data.customAnswers,
        schemaVersion: 1,
        qrCredentialId: generatedCredHash,
        attendanceStatus: "not_checked_in",
      };

      saveSubmission(submissionRecord);

      const { rawToken, tokenHash } = generateTicketBearerToken();
      const previewTicketNumber = `TKT-${generatedRegId.replace(/^REG-/, "")}`;
      const previewBaseUrl = getAppEnv().appUrl.replace(/\/+$/, "");
      const previewLiveTicketUrl = `${previewBaseUrl}/tickets/${rawToken}`;

      saveStoredPreviewTicket({
        ticketId: `tkt-${Date.now().toString(36)}`,
        ticketNumber: previewTicketNumber,
        bearerTokenHash: tokenHash,
        registrationId: generatedRegId,
        qrCredentialId: generatedCredHash,
        eventId: event.id,
        eventTitle: event.title,
        eventSlug: event.slug,
        venue: event.venue,
        venueMode: event.venueMode,
        startDate: event.startDate,
        endDate: event.endDate,
        attendeeName: data.attendeeName,
        teamName: data.mode === "team" ? data.teamName || null : null,
        ticketStatus: "active",
        attendanceStatus: "not_checked_in",
        liveTicketUrl: previewLiveTicketUrl,
        createdAt: submittedAt,
      });

      return {
        success: true,
        data: {
          registrationId: generatedRegId,
          qrCredentialId: generatedCredHash,
          attendeeName: data.attendeeName,
          email: normalizedEmail,
          teamName: data.mode === "team" ? data.teamName || undefined : undefined,
          eventTitle: event.title,
          registeredAt: submittedAt,
          ticketNumber: previewTicketNumber,
          liveTicketUrl: previewLiveTicketUrl,
        },
        message: "Registration confirmed successfully (preview mode).",
      };
    }

    // -------------------------------------------------------------------------
    // PRODUCTION DATABASE BRANCH (PostgreSQL RPC with row lock & ACID invariants)
    // -------------------------------------------------------------------------

    // Strict UUID validation on eventId in production
    if (!isValidUuid(data.eventId)) {
      return {
        success: false,
        error: "INVALID_EVENT_ID",
        message: "Invalid event ID format.",
      };
    }

    const authoritativeEventId = data.eventId;
    let event = null;

    try {
      event = await SketchRepository.getEventById(authoritativeEventId);
    } catch {
      return {
        success: false,
        error: "DATABASE_ERROR",
        message: "Database service temporarily unavailable. Please try again.",
      };
    }

    if (!event) {
      return {
        success: false,
        error: "EVENT_NOT_FOUND",
        message: "Event does not exist.",
      };
    }

    // Enforce event ID / slug consistency
    if (data.slug && event.slug !== data.slug) {
      return {
        success: false,
        error: "EVENT_MISMATCH",
        message: "Event identifier does not match the requested event slug.",
      };
    }

    // Pre-flight checks on resolved event
    if (event.lifecycle !== "published" && event.lifecycle !== "live") {
      return {
        success: false,
        error: "EVENT_NOT_ACTIVE",
        message: "This event is not accepting registrations.",
      };
    }

    if (event.registrationState !== "open") {
      return {
        success: false,
        error: "REGISTRATION_CLOSED",
        message: "Registration for this event is closed or full.",
      };
    }

    if (new Date() >= new Date(event.endDate)) {
      return {
        success: false,
        error: "EVENT_ENDED",
        message: "Registration has concluded for this event.",
      };
    }

    if (data.mode === "team") {
      if (!event.hasTeams) {
        return {
          success: false,
          error: "TEAMS_NOT_ALLOWED",
          message: "This event does not permit team registrations.",
        };
      }

      const totalTeamCount = 1 + data.teamMembers.length;
      if (event.minTeamSize && totalTeamCount < event.minTeamSize) {
        return {
          success: false,
          error: "TEAM_TOO_SMALL",
          message: `Team size is below the minimum required (${event.minTeamSize}).`,
        };
      }
      if (event.maxTeamSize && totalTeamCount > event.maxTeamSize) {
        return {
          success: false,
          error: "TEAM_TOO_LARGE",
          message: `Team size exceeds the maximum allowed (${event.maxTeamSize}).`,
        };
      }
    }

    const regCountToAdd = data.mode === "team" ? 1 + data.teamMembers.length : 1;
    if ((event.registeredCount + regCountToAdd) > event.capacity) {
      return {
        success: false,
        error: "CAPACITY_EXCEEDED",
        message: "Not enough capacity remaining for this registration.",
      };
    }

    // Call atomic PostgreSQL RPC via repository
    const regResult = await SketchRepository.registerParticipant({
      eventId: authoritativeEventId,
      mode: data.mode as RegistrationMode,
      attendeeName: data.attendeeName,
      email: normalizedEmail,
      phone: data.phone || undefined,
      department: data.department || undefined,
      year: data.year || undefined,
      teamName: data.mode === "team" ? data.teamName || undefined : undefined,
      teamMembers: mappedTeamMembers.length > 0 ? mappedTeamMembers : undefined,
      customAnswers: data.customAnswers,
    });

    if (!regResult.success) {
      if (regResult.error === "ALREADY_REGISTERED") {
        const existing = await SketchRepository.getRegistrationByEventAndEmail(
          authoritativeEventId,
          normalizedEmail,
          data.attendeeName
        );

        if (existing) {
          const appUrl = getAppEnv().appUrl.replace(/\/+$/, "");
          let liveTicketUrl = existing.liveTicketUrl;
          let ticketNumber = existing.ticketNumber;

          // Only issue a ticket when none exists yet; never overwrite or rotate an existing ticket's bearer token
          if (!existing.ticketId) {
            const { rawToken, tokenHash } = generateTicketBearerToken();
            ticketNumber = ticketNumber || `TKT-${existing.registrationId.replace(/^REG-/, "")}`;

            const ticketRes = await SketchRepository.issueOrReconcileTicket({
              registrationId: existing.id,
              bearerTokenHash: tokenHash,
              ticketNumber,
            });

            if (ticketRes.ticketNumber) {
              ticketNumber = ticketRes.ticketNumber;
            }

            if (ticketRes.success && !ticketRes.isExisting) {
              liveTicketUrl = `${appUrl}/tickets/${rawToken}`;
              await SketchRepository.updateOutboxTicketPassPayload({
                eventId: authoritativeEventId,
                recipientEmail: normalizedEmail,
                liveTicketUrl,
                ticketNumber,
              });
            }
          }

          return {
            success: false,
            error: "ALREADY_REGISTERED",
            message: "You are already registered for this event.",
            data: {
              registrationId: existing.registrationId,
              qrCredentialId: existing.qrCredentialId,
              attendeeName: existing.attendeeName,
              email: normalizedEmail,
              teamName: existing.teamName,
              eventTitle: event.title,
              registeredAt: existing.createdAt,
              ticketNumber,
              liveTicketUrl,
              isExisting: true,
            },
          };
        }
      }

      const isSafeError = regResult.error && regResult.error in SAFE_BUSINESS_ERRORS;
      if (!isSafeError) {
        console.error("[registerForEventAction] Unexpected registration database error:", {
          code: regResult.error,
        });
      }

      return {
        success: false,
        error: regResult.error || "REGISTRATION_FAILED",
        message: isSafeError
          ? regResult.message || SAFE_BUSINESS_ERRORS[regResult.error!]
          : "Database service temporarily unavailable. Please try again.",
      };
    }

    const appUrl = getAppEnv().appUrl.replace(/\/+$/, "");
    let issuedTicketNumber = `TKT-${regResult.registrationId!.replace(/^REG-/, "")}`;
    let liveTicketUrl: string | undefined;

    // Automatically issue the official ticket and wire rotating QR access link into communications outbox
    let regRowId = regResult.registrationRowId;
    if (!regRowId && regResult.registrationId) {
      try {
        const supabase: any = createAdminClient() || (await createClient());
        if (supabase && typeof supabase.from === "function") {
          const resQuery = supabase.from("registrations");
          if (resQuery && typeof resQuery.select === "function") {
            const { data: regRow } = await resQuery
              .select("id")
              .eq("registration_id", regResult.registrationId)
              .maybeSingle();
            if (regRow?.id) {
              regRowId = regRow.id;
            }
          }
        }
      } catch {
        // ignore
      }
    }

    if (regRowId) {
      try {
        const { rawToken, tokenHash } = generateTicketBearerToken();
        const ticketRes = await SketchRepository.issueOrReconcileTicket({
          registrationId: regRowId,
          bearerTokenHash: tokenHash,
          ticketNumber: issuedTicketNumber,
        });

        if (ticketRes.ticketNumber) {
          issuedTicketNumber = ticketRes.ticketNumber;
        }

        if (ticketRes.success && !ticketRes.isExisting) {
          liveTicketUrl = `${appUrl}/tickets/${rawToken}`;

          const canonicalQrValue =
            regResult.qrCredentialId || regResult.registrationId || issuedTicketNumber;
          const qrCodeDataUrl = canonicalQrValue
            ? buildSignedQrUrl(canonicalQrValue, appUrl)
            : undefined;

          await SketchRepository.updateOutboxTicketPassPayload({
            eventId: authoritativeEventId,
            recipientEmail: normalizedEmail,
            liveTicketUrl,
            ticketNumber: issuedTicketNumber,
            qrCodeDataUrl,
          });
        }

        // Reconcile tickets for individual team members if team registration
        if (data.mode === "team" && mappedTeamMembers.length > 0) {
          try {
            const supabase: any = createAdminClient() || (await createClient());
            if (supabase && typeof supabase.from === "function") {
              const memberEmails = mappedTeamMembers.map((m) => m.email.toLowerCase().trim());
              const resQuery = supabase.from("registrations");
              if (resQuery && typeof resQuery.select === "function") {
                const { data: memberRegs } = await resQuery
                  .select("id, registration_id, qr_credential_id, email")
                  .eq("event_id", authoritativeEventId)
                  .in("email", memberEmails);

                if (memberRegs && memberRegs.length > 0) {
                  for (const member of memberRegs) {
                    const memberTokens = generateTicketBearerToken();
                    const memberTicketNum = `TKT-${member.registration_id.replace(/^REG-/, "")}`;
                    const memberTicketRes = await SketchRepository.issueOrReconcileTicket({
                      registrationId: member.id,
                      bearerTokenHash: memberTokens.tokenHash,
                      ticketNumber: memberTicketNum,
                    });
                    if (memberTicketRes.success && !memberTicketRes.isExisting) {
                      const memberLiveUrl = `${appUrl}/tickets/${memberTokens.rawToken}`;
                      const memberCanonicalQr =
                        member.qr_credential_id || member.registration_id || memberTicketNum;
                      const memberQrDataUrl = memberCanonicalQr
                        ? buildSignedQrUrl(memberCanonicalQr, appUrl)
                        : undefined;

                      await SketchRepository.updateOutboxTicketPassPayload({
                        eventId: authoritativeEventId,
                        recipientEmail: member.email,
                        liveTicketUrl: memberLiveUrl,
                        ticketNumber: memberTicketRes.ticketNumber || memberTicketNum,
                        qrCodeDataUrl: memberQrDataUrl,
                      });
                    }
                  }
                }
              }
            }
          } catch (memberErr) {
            console.error("[registerForEventAction] Failed to reconcile team member tickets:", memberErr);
          }
        }
      } catch (ticketErr) {
        console.warn("[registerForEventAction] Ticket issuance or outbox payload update skipped:", ticketErr);
      }

      // Immediately dispatch queued registration/pass emails via the configured provider (e.g. Brevo)
      // instead of waiting for the background cron job.
      try {
        const worker = new EmailOutboxWorker();
        await worker.processBatch(10);
      } catch (emailErr) {
        console.warn("[registerForEventAction] Immediate outbox dispatch skipped (will retry via cron):", emailErr);
      }
    }

    revalidatePath(`/e/${event.slug}`);
    revalidatePath(`/events/${authoritativeEventId}`);
    revalidatePath("/events");
    revalidatePath("/participants");

    return {
      success: true,
      data: {
        registrationId: regResult.registrationId!,
        qrCredentialId: regResult.qrCredentialId!,
        attendeeName: data.attendeeName,
        email: normalizedEmail,
        teamName: data.mode === "team" ? data.teamName || undefined : undefined,
        eventTitle: event.title,
        registeredAt: new Date().toISOString(),
        ticketNumber: issuedTicketNumber,
        liveTicketUrl,
        isExisting: false,
      },
      message: "Registration confirmed successfully.",
    };
  } catch (err: any) {
    console.error("[registerForEventAction] Unhandled registration exception:", {
      message: err instanceof Error ? err.message : "Unknown error",
    });
    return {
      success: false,
      error: "SERVER_ERROR",
      message: "An unexpected error occurred while processing registration. Please try again.",
    };
  }
}

// -----------------------------------------------------------------------------
// STANDALONE / SPRINT REGISTRATION ACTION SUITE
// -----------------------------------------------------------------------------
import { MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { EventItem } from "@/types";
import {
  registrationActionSchema,
  type RegistrationActionInput,
  type RegistrationActionResult,
} from "@/lib/validations/registration-schemas";

export type { RegistrationActionInput, RegistrationActionResult };

/**
 * Resolves event by slug or id from database or fallback mock dataset
 */
async function resolveEvent(slugOrId: string): Promise<EventItem | null> {
  const rawIdentifier = slugOrId.trim();
  const normalized = rawIdentifier.toLowerCase();
  const cleanSlug = normalized.replace(/^sketch-/i, "");

  if (!SketchRepository.isPreview()) {
    try {
      const viaRepo =
        (await SketchRepository.getEventBySlug(cleanSlug)) ||
        (normalized !== cleanSlug ? await SketchRepository.getEventBySlug(normalized) : null) ||
        (isValidUuid(rawIdentifier) ? await SketchRepository.getEventById(rawIdentifier) : null);
      return viaRepo || null;
    } catch {
      return null;
    }
  } else {
    const supabase = await createClient();
    if (supabase && typeof (supabase as any).from === "function") {
      try {
        const bySlugRes = await (supabase as any)
          .from("events")
          .select("*")
          .eq("slug", cleanSlug)
          .maybeSingle();
        if (!bySlugRes?.error && bySlugRes?.data) {
          return {
            id: bySlugRes.data.id,
            slug: bySlugRes.data.slug,
            title: bySlugRes.data.title,
            category: bySlugRes.data.category,
            shortDescription: bySlugRes.data.short_description || "",
            description: bySlugRes.data.description || "",
            posterUrl: bySlugRes.data.poster_url || "",
            startDate: bySlugRes.data.start_date,
            endDate: bySlugRes.data.end_date,
            venue: bySlugRes.data.venue,
            venueMode: bySlugRes.data.venue_mode,
            capacity: bySlugRes.data.capacity,
            registeredCount: bySlugRes.data.registered_count ?? 0,
            checkedInCount: bySlugRes.data.checked_in_count ?? 0,
            lifecycle: bySlugRes.data.lifecycle,
            registrationState: bySlugRes.data.registration_state,
            hasTeams: Boolean(bySlugRes.data.has_teams),
            minTeamSize: bySlugRes.data.min_team_size || undefined,
            maxTeamSize: bySlugRes.data.max_team_size || undefined,
            hasRounds: Boolean(bySlugRes.data.has_rounds),
            featured: Boolean(bySlugRes.data.featured),
          };
        }
        if (isValidUuid(rawIdentifier)) {
          const byIdRes = await (supabase as any)
            .from("events")
            .select("*")
            .eq("id", rawIdentifier)
            .maybeSingle();
          if (!byIdRes?.error && byIdRes?.data) {
            return {
              id: byIdRes.data.id,
              slug: byIdRes.data.slug,
              title: byIdRes.data.title,
              category: byIdRes.data.category,
              shortDescription: byIdRes.data.short_description || "",
              description: byIdRes.data.description || "",
              posterUrl: byIdRes.data.poster_url || "",
              startDate: byIdRes.data.start_date,
              endDate: byIdRes.data.end_date,
              venue: byIdRes.data.venue,
              venueMode: byIdRes.data.venue_mode,
              capacity: byIdRes.data.capacity,
              registeredCount: byIdRes.data.registered_count ?? 0,
              checkedInCount: byIdRes.data.checked_in_count ?? 0,
              lifecycle: byIdRes.data.lifecycle,
              registrationState: byIdRes.data.registration_state,
              hasTeams: Boolean(byIdRes.data.has_teams),
              minTeamSize: byIdRes.data.min_team_size || undefined,
              maxTeamSize: byIdRes.data.max_team_size || undefined,
              hasRounds: Boolean(byIdRes.data.has_rounds),
              featured: Boolean(byIdRes.data.featured),
            };
          }
        }
      } catch {
        // Ignore and fallback to local preview events
      }
    }
  }

  // Check static/stored preview events (for local preview mode)
  const storedEvents = getStoredEvents();
  const candidates = storedEvents.length > 0 ? storedEvents : MOCK_EVENTS;
  const found = candidates.find((e) => {
    const s = e.slug.toLowerCase();
    const id = e.id.toLowerCase();
    return s === normalized || s === cleanSlug || id === normalized;
  });
  return found || null;
}

/**
 * Authoritatively validates and processes event registrations.
 * Accepts an optional event resolver to allow hermetic unit testing.
 */
export async function validateAndProcessRegistration(
  rawInput: unknown,
  customEventResolver?: (slugOrId: string) => Promise<EventItem | null> | EventItem | null,
  customExistingRoster?: Set<string>
): Promise<RegistrationActionResult> {
  // 1. Zod Payload & Type Validation
  const parseResult = registrationActionSchema.safeParse(rawInput);
  if (!parseResult.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parseResult.error.issues) {
      const path = issue.path.join(".");
      fieldErrors[path] = issue.message;
    }
    return {
      success: false,
      error: "Validation failed. Please correct the highlighted errors.",
      fieldErrors,
    };
  }

  const data = parseResult.data;

  // 2. Authoritative Server Event Resolution
  const event = customEventResolver
    ? await customEventResolver(data.eventSlug)
    : await resolveEvent(data.eventSlug);

  if (!event) {
    return {
      success: false,
      error: "Event not found. Please verify the event link.",
    };
  }

  // 3. Event Lifecycle & Eligibility Verification
  if (event.lifecycle === "draft" || event.registrationState === "upcoming") {
    return {
      success: false,
      error: "Registration for this event is not yet open.",
    };
  }

  if (event.lifecycle === "completed" || event.lifecycle === "archived") {
    return {
      success: false,
      error: "This event has already concluded. Registrations are closed.",
    };
  }

  if (event.registrationState === "closed") {
    return {
      success: false,
      error: "Registration for this event is officially closed.",
    };
  }

  // 4. Capacity Verification
  if (
    event.registrationState === "full" ||
    (event.capacity > 0 && event.registeredCount >= event.capacity)
  ) {
    return {
      success: false,
      error: "Event capacity has been reached. No additional registrations can be accepted.",
    };
  }

  // 5. Team Configuration & Capacity Verification
  if (data.mode === "team") {
    if (!event.hasTeams) {
      return {
        success: false,
        error: "This event only accepts individual registrations.",
      };
    }

    const totalTeamSize = 1 + data.teamMembers.length; // Captain + members

    if (event.minTeamSize && totalTeamSize < event.minTeamSize) {
      return {
        success: false,
        error: `Team size is too small. A minimum of ${event.minTeamSize} members is required (including team captain).`,
      };
    }

    if (event.maxTeamSize && totalTeamSize > event.maxTeamSize) {
      return {
        success: false,
        error: `Team size exceeds maximum allowed. At most ${event.maxTeamSize} members permitted.`,
      };
    }

    // Check duplicate emails within team roster
    const memberEmails = data.teamMembers.map((m) => m.email.toLowerCase().trim());
    const allEmails = [data.email.toLowerCase().trim(), ...memberEmails];
    const uniqueEmails = new Set(allEmails);
    if (uniqueEmails.size !== allEmails.length) {
      return {
        success: false,
        error: "Duplicate email detected within team roster. Each team member must have a unique email address.",
      };
    }

    // Check remaining capacity accommodates entire team
    if (event.capacity > 0 && event.registeredCount + totalTeamSize > event.capacity) {
      const remainingSlots = Math.max(0, event.capacity - event.registeredCount);
      return {
        success: false,
        error: `Not enough remaining spots for this team. Only ${remainingSlots} slot(s) remain.`,
      };
    }
  } else {
    if (event.hasTeams && event.minTeamSize && event.minTeamSize > 1) {
      return {
        success: false,
        error: "This event requires team registration. Individual registrations are not accepted.",
      };
    }
  }

  // 6. Duplicate Registration Check (preview/explicit mock roster pre-check; production enforces DB unique index)
  const existingRosterEmails = customExistingRoster
    ? new Set(Array.from(customExistingRoster).map((e) => e.toLowerCase().trim()))
    : SketchRepository.isPreview()
    ? new Set(
        MOCK_PARTICIPANTS.filter((p) => p.eventId.toLowerCase() === event.id.toLowerCase()).map((p) =>
          p.email.toLowerCase().trim()
        )
      )
    : new Set<string>();

  if (existingRosterEmails.has(data.email.toLowerCase().trim())) {
    return {
      success: false,
      error: `The email address "${data.email}" is already registered for this event. Duplicate registrations are not permitted.`,
    };
  }

  if (data.mode === "team") {
    for (const member of data.teamMembers) {
      if (existingRosterEmails.has(member.email.toLowerCase().trim())) {
        return {
          success: false,
          error: `Team member email "${member.email}" is already registered for this event.`,
        };
      }
    }
  }

  // 7. Persistence Boundary Check
  const supabase = await createClient();
  if (supabase || !SketchRepository.isPreview()) {
    if (!isValidUuid(event.id)) {
      return {
        success: false,
        error: SAFE_BUSINESS_ERRORS.INVALID_EVENT_ID,
      };
    }

    if (!supabase || typeof (supabase as any).rpc !== "function") {
      return {
        success: false,
        error: "Database persistence client is unavailable. Registration was not recorded.",
      };
    }

    const { data: rpcData, error: rpcErr } = await (supabase as any).rpc("register_for_event", {
      p_event_id: event.id,
      p_mode: data.mode,
      p_attendee_name: data.attendeeName,
      p_email: data.email.toLowerCase().trim(),
      p_phone: data.phone || null,
      p_department: data.department || null,
      p_year: data.year || null,
      p_team_name: data.mode === "team" ? data.teamName : null,
      p_team_members:
        data.mode === "team"
          ? data.teamMembers.map((m) => ({
              name: m.name,
              email: m.email.toLowerCase().trim(),
              phone: m.phone || undefined,
              department: m.department || undefined,
            }))
          : [],
      p_custom_answers: data.answers || {},
    });

    if (rpcErr || !rpcData?.success) {
      return {
        success: false,
        error: rpcData?.message || "Failed to persist registration in database.",
      };
    }

    return {
      success: true,
      registrationId: rpcData.registration_id,
      qrCredentialId: rpcData.qr_credential_id,
      registeredAt: new Date().toISOString(),
      attendeeName: data.attendeeName,
      email: data.email.toLowerCase().trim(),
      teamName: data.mode === "team" ? data.teamName : undefined,
      isMockPreview: false,
    };
  }

  // Explicit Preview Mode (no Supabase persistence — returns ephemeral/mock preview result clearly flagged)
  const registrationId = `REG-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const qrCredentialId = `qr_cred_${crypto.randomUUID().replace(/-/g, "").substring(0, 16)}`;
  const registeredAt = new Date().toISOString();

  return {
    success: true,
    registrationId,
    qrCredentialId,
    registeredAt,
    attendeeName: data.attendeeName,
    email: data.email.toLowerCase().trim(),
    teamName: data.mode === "team" ? data.teamName : undefined,
    isMockPreview: true,
  };
}

/**
 * Server Action: Authoritatively validates and processes event registrations
 */
export async function registerParticipantAction(
  rawInput: unknown
): Promise<RegistrationActionResult> {
  return validateAndProcessRegistration(rawInput);
}
