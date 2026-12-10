"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { SketchRepository } from "@/lib/supabase/repository";
import { ActionResult } from "@/app/actions/event-actions";
import { AdminUser } from "@/types";
import QRCode from "qrcode";
import { generateTicketBearerToken } from "@/lib/ticket/rotating-qr";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { EmailOutboxWorker } from "@/lib/email/worker";
import { getAppEnv } from "@/lib/env";
import { getStoredCommunications, saveCommunication } from "@/lib/registration-store";

const BatchRedispatchPassesSchema = z.object({
  eventId: z.string().min(1, "Event identifier is required"),
  recipientEmail: z.string().email().optional(),
  registrationId: z.string().trim().min(1).optional(),
});

export type BatchRedispatchPassesInput = z.infer<typeof BatchRedispatchPassesSchema>;

const EnqueueDispatchSchema = z.object({
  eventId: z.string().min(1, "Event identifier is required"),
  subject: z.string().trim().min(1, "Subject line is required"),
  audience: z.enum(["all", "checked_in", "pending"]),
  bodyContent: z.string().optional(),
  scheduledAt: z.string().optional(),
});

const BulkJobIdsSchema = z.object({
  jobIds: z
    .array(z.string().trim().min(1, "Job identifier cannot be empty"))
    .min(1, "Select at least one dispatch record.")
    .max(100, "Bulk operations are limited to 100 records at a time."),
});

const ArchiveJobsSchema = BulkJobIdsSchema.extend({
  archive: z.boolean(),
});

export type EnqueueDispatchInput = z.infer<typeof EnqueueDispatchSchema>;

export interface OutboxMutationResult {
  processedIds: string[];
  skipped: Array<{ id: string; reason: string }>;
}

/**
 * Enforces authenticated admin session and 'communications:send' RBAC permission.
 */
async function requireCommunicationsAccess(
  actionDescription: string
): Promise<{ ok: true; user: AdminUser; isPreview?: boolean } | { ok: false; response: ActionResult<never> }> {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return {
      ok: false,
      response: {
        success: false,
        error: "UNAUTHORIZED",
        message: `You must be signed in as an administrator to ${actionDescription}.`,
      },
    };
  }

  if (!hasPermission(session.user.role, "communications:send")) {
    return {
      ok: false,
      response: {
        success: false,
        error: "FORBIDDEN",
        message: `You do not have permission to ${actionDescription}.`,
      },
    };
  }

  return { ok: true, user: session.user, isPreview: session.isPreview };
}

/**
 * Server Action: Enqueue communication dispatch to outbox
 *
 * Enforces authenticated admin session and RBAC permission ('communications:send').
 * Resolves audience cohort from authoritative participant repository and logs to audit trail.
 */
export async function enqueueDispatchAction(
  rawData: unknown
): Promise<ActionResult<{ enqueuedCount: number }>> {
  try {
    const auth = await requireCommunicationsAccess("dispatch communications");
    if (!auth.ok) return auth.response;

    const parseResult = EnqueueDispatchSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid dispatch parameters.",
      };
    }

    const { eventId, subject, audience, bodyContent, scheduledAt } = parseResult.data;

    const participants = await SketchRepository.listParticipants({
      eventId,
      attendanceStatus:
        audience === "checked_in" ? "checked_in" : audience === "pending" ? "not_checked_in" : undefined,
    });

    if (participants.length === 0) {
      return {
        success: false,
        error: "NO_RECIPIENTS",
        message: "No registered participants matched the selected audience filter for this event.",
      };
    }

    const recipients = participants.map((p) => ({
      email: p.email,
      name: p.name,
    }));

    const result = await SketchRepository.enqueueCommunication({
      eventId,
      subject,
      templateType: "announcement",
      recipients,
      payload: {
        bodyContent: bodyContent || "",
        audience,
        sender: auth.user.name,
      },
      scheduledAt,
      actorName: auth.user.name,
      actorEmail: auth.user.email,
    });

    // If scheduled for immediate dispatch, trigger outbox worker for instant delivery (skip in test environment to preserve outbox state verification)
    if (!scheduledAt && process.env.NODE_ENV !== "test") {
      try {
        const worker = new EmailOutboxWorker();
        await worker.processBatch(Math.max(recipients.length, 10));
      } catch (workerErr: any) {
        console.warn("[enqueueDispatchAction] Immediate dispatch background error:", workerErr?.message);
      }
    }

    revalidatePath("/communications");
    revalidatePath("/audit");
    revalidatePath("/");

    return {
      success: true,
      data: { enqueuedCount: result.enqueuedCount },
      message: `Successfully queued dispatch for ${result.enqueuedCount} recipients.`,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    console.error("[enqueueDispatchAction] Failed:", { message: errorMessage });

    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: errorMessage || "An unexpected error occurred while queuing communication.",
    };
  }
}

/**
 * Server Action: Retry an eligible failed email outbox job
 *
 * Enforces authenticated admin session and RBAC permission.
 * Resets attempts = 0 and clears last_error; only updates jobs in 'failed' status.
 */
export async function retryFailedDispatchAction(
  jobId: string
): Promise<ActionResult<{ retried: boolean }>> {
  try {
    const auth = await requireCommunicationsAccess("retry communications");
    if (!auth.ok) return auth.response;

    if (!jobId || typeof jobId !== "string" || !jobId.trim()) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: "A valid communication job ID is required.",
      };
    }

    const result = await SketchRepository.retryFailedCommunication(jobId.trim(), {
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorEmail: auth.user.email,
    });
    if (!result.success) {
      return {
        success: false,
        error: "RETRY_FAILED",
        message: result.message || "Failed to retry delivery for this communication job.",
      };
    }

    // In production/runtime, trigger outbox worker for retried job (skip in test environment to preserve outbox state verification)
    if (process.env.NODE_ENV !== "test") {
      try {
        const worker = new EmailOutboxWorker();
        await worker.processSingleJob(jobId.trim());
      } catch (workerErr: any) {
        console.warn("[retryFailedDispatchAction] Immediate dispatch error:", workerErr?.message);
      }
    }

    revalidatePath("/communications");
    revalidatePath("/audit");

    return {
      success: true,
      data: { retried: true },
      message: "Communication queued for immediate retry.",
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: errorMessage || "Failed to retry communication.",
    };
  }
}

/**
 * Server Action: Cancel one or more queued communication outbox jobs
 *
 * Only jobs still in 'queued' status are transitioned to 'cancelled'.
 * Claimed ('processing'), 'sent', or 'failed' jobs are safely skipped.
 */
export async function cancelOutboxJobsAction(
  rawData: unknown
): Promise<ActionResult<OutboxMutationResult>> {
  try {
    const auth = await requireCommunicationsAccess("cancel queued communications");
    if (!auth.ok) return auth.response;

    const parseResult = BulkJobIdsSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid job IDs provided.",
      };
    }

    const res = await SketchRepository.cancelOutboxJobs({
      jobIds: parseResult.data.jobIds,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorEmail: auth.user.email,
    });

    if (!res.success) {
      return {
        success: false,
        error: "CANCEL_FAILED",
        message: res.message || "No eligible queued dispatches could be cancelled.",
        ...(res.skipped.length > 0
          ? { details: { skipped: res.skipped.map((s) => `${s.id}: ${s.reason}`) } }
          : {}),
      };
    }

    revalidatePath("/communications");
    revalidatePath("/audit");

    return {
      success: true,
      data: { processedIds: res.processedIds, skipped: res.skipped },
      message: res.message,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: errorMessage || "Failed to cancel communication jobs.",
    };
  }
}

/**
 * Server Action: Permanently delete eligible queued or failed outbox jobs
 *
 * Strictly forbids deleting 'sent', 'processing', or 'cancelled' records.
 */
export async function deleteOutboxJobsAction(
  rawData: unknown
): Promise<ActionResult<OutboxMutationResult>> {
  try {
    const auth = await requireCommunicationsAccess("delete outbox records");
    if (!auth.ok) return auth.response;

    const parseResult = BulkJobIdsSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid job IDs provided.",
      };
    }

    const res = await SketchRepository.deleteOutboxJobs({
      jobIds: parseResult.data.jobIds,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorEmail: auth.user.email,
    });

    if (!res.success) {
      return {
        success: false,
        error: "DELETE_FAILED",
        message: res.message || "No eligible outbox records could be deleted.",
        ...(res.skipped.length > 0
          ? { details: { skipped: res.skipped.map((s) => `${s.id}: ${s.reason}`) } }
          : {}),
      };
    }

    revalidatePath("/communications");
    revalidatePath("/audit");

    return {
      success: true,
      data: { processedIds: res.processedIds, skipped: res.skipped },
      message: res.message,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: errorMessage || "Failed to delete outbox records.",
    };
  }
}

/**
 * Server Action: Archive or unarchive sent/failed outbox jobs
 *
 * Preserves delivery timestamps, status, attempts, and error telemetry.
 */
export async function archiveOutboxJobsAction(
  rawData: unknown
): Promise<ActionResult<OutboxMutationResult>> {
  try {
    const auth = await requireCommunicationsAccess("archive outbox records");
    if (!auth.ok) return auth.response;

    const parseResult = ArchiveJobsSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid archive request.",
      };
    }

    const res = await SketchRepository.archiveOutboxJobs({
      jobIds: parseResult.data.jobIds,
      archive: parseResult.data.archive,
      actorId: auth.user.id,
      actorName: auth.user.name,
      actorEmail: auth.user.email,
    });

    if (!res.success) {
      return {
        success: false,
        error: "ARCHIVE_FAILED",
        message: res.message || "No eligible dispatches were updated.",
        ...(res.skipped.length > 0
          ? { details: { skipped: res.skipped.map((s) => `${s.id}: ${s.reason}`) } }
          : {}),
      };
    }

    revalidatePath("/communications");
    revalidatePath("/audit");

    return {
      success: true,
      data: { processedIds: res.processedIds, skipped: res.skipped },
      message: res.message,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    return {
      success: false,
      error: "INTERNAL_ERROR",
      message: errorMessage || "Failed to archive outbox records.",
    };
  }
}

/**
 * Server Action: Batch or Individual Pass Re-dispatch
 *
 * Enforces admin session and 'communications:send' permission.
 * Resolves event attendees, issues/reconciles official ticket pass payloads,
 * enqueues them in communications_outbox, and immediately processes delivery.
 */
export async function batchRedispatchPassesAction(
  rawData: unknown
): Promise<
  ActionResult<{
    dispatchedCount: number;
    succeededCount: number;
    skippedCount: number;
    failedCount: number;
    results: Array<{ email: string; status: "queued" | "skipped" | "failed"; reason?: string }>;
    message: string;
  }>
> {
  try {
    const auth = await requireCommunicationsAccess("re-dispatch event passes");
    if (!auth.ok) return auth.response;

    const parseResult = BatchRedispatchPassesSchema.safeParse(rawData);
    if (!parseResult.success) {
      return {
        success: false,
        error: "VALIDATION_FAILED",
        message: parseResult.error.issues[0]?.message || "Invalid pass re-dispatch request.",
      };
    }

    const { eventId, recipientEmail, registrationId } = parseResult.data;

    const event = await SketchRepository.getEventById(eventId);
    if (!event) {
      return {
        success: false,
        error: "EVENT_NOT_FOUND",
        message: "The specified event could not be found.",
      };
    }

    const allParticipants = await SketchRepository.listParticipants({ eventId });
    const targetParticipants = registrationId
      ? allParticipants.filter(
          (p) =>
            p.status !== "cancelled" &&
            (p.id === registrationId || p.registrationId === registrationId)
        )
      : recipientEmail
      ? allParticipants.filter(
          (p) =>
            p.status !== "cancelled" &&
            p.email.toLowerCase().trim() === recipientEmail.toLowerCase().trim()
        )
      : allParticipants.filter((p) => p.status !== "cancelled");

    if (targetParticipants.length === 0) {
      return {
        success: false,
        error: "NO_RECIPIENTS",
        message: registrationId
          ? `No confirmed registration found for ID "${registrationId}".`
          : recipientEmail
          ? `No confirmed registration found for email "${recipientEmail}".`
          : "No confirmed attendees found for this event.",
      };
    }

    const appUrl = getAppEnv().appUrl.replace(/\/+$/, "");
    const results: Array<{ email: string; status: "queued" | "skipped" | "failed"; reason?: string }> = [];
    let succeededCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    if (auth.isPreview !== false && SketchRepository.isPreview()) {
      const existingOutbox = getStoredCommunications();
      for (const p of targetParticipants) {
        const normalizedEmail = p.email.trim().toLowerCase();
        const normalizedName = p.name.trim().toLowerCase();
        const matchesParticipantJob = (job: any) => {
          const payloadRegId = job?.payload?.registration_id;
          if (typeof payloadRegId === "string" && payloadRegId.trim()) {
            return payloadRegId === p.registrationId;
          }
          if (job?.recipientName && job.recipientName.trim().toLowerCase() !== normalizedName) {
            return false;
          }
          return true;
        };
        const activeDuplicate = existingOutbox.find(
          (job) =>
            job.eventId === eventId &&
            (job.recipientEmail || "").trim().toLowerCase() === normalizedEmail &&
            job.type === "confirmation" &&
            (job.status === "queued" || job.status === "processing") &&
            matchesParticipantJob(job)
        );
        if (activeDuplicate) {
          skippedCount++;
          results.push({ email: p.email, status: "skipped", reason: "Pass dispatch already queued or processing." });
          continue;
        }

        const priorPass = existingOutbox.find(
          (job) =>
            job.eventId === eventId &&
            (job.recipientEmail || "").trim().toLowerCase() === normalizedEmail &&
            job.type === "confirmation" &&
            typeof (job as any).payload?.live_ticket_url === "string" &&
            matchesParticipantJob(job)
        );
        const ticketNumber = p.ticketNumber || `TKT-${p.registrationId.replace(/^REG-/, "")}`;
        let liveTicketUrl = (priorPass as any)?.payload?.live_ticket_url as string | undefined;

        if (!liveTicketUrl && !(p as any).ticketId && !p.ticketNumber) {
          const { rawToken, tokenHash } = generateTicketBearerToken();
          await SketchRepository.issueOrReconcileTicket({
            registrationId: p.id,
            bearerTokenHash: tokenHash,
            ticketNumber,
          });
          liveTicketUrl = `${appUrl}/tickets/${rawToken}`;
        }

        if (!liveTicketUrl) {
          failedCount++;
          results.push({
            email: p.email,
            status: "failed",
            reason: "Existing ticket lacks a stored pass link; use explicit ticket rotation to reissue.",
          });
          continue;
        }

        saveCommunication({
          id: `comm-pass-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          eventId,
          eventTitle: event.title,
          recipientEmail: p.email,
          recipientName: p.name,
          subject: `Official Admission Pass: ${event.title}`,
          type: "confirmation",
          recipientCount: 1,
          status: "queued",
          attempts: 0,
          scheduledAt: new Date().toISOString(),
        });

        succeededCount++;
        results.push({ email: p.email, status: "queued" });
      }

      if (succeededCount === 0 && failedCount > 0) {
        return {
          success: false,
          error: "REDISPATCH_FAILED",
          message: results.find((r) => r.status === "failed")?.reason || "Failed to dispatch passes in preview store.",
        };
      }

      revalidatePath(`/events/${eventId}`);
      revalidatePath("/communications");
      const previewMsg = `Enqueued ${succeededCount} pass(es) (${skippedCount} skipped, ${failedCount} failed) in preview store.`;
      return {
        success: true,
        data: {
          dispatchedCount: succeededCount,
          succeededCount,
          skippedCount,
          failedCount,
          results,
          message: previewMsg,
        },
        message: previewMsg,
      };
    }

    const supabase: any = createAdminClient() || (await createClient());
    if (!supabase || typeof supabase.from !== "function") {
      return {
        success: false,
        error: "DATABASE_UNAVAILABLE",
        message: "Communications database client is unavailable.",
      };
    }

    for (const p of targetParticipants) {
      const normalizedEmail = p.email.trim().toLowerCase();
      const normalizedName = p.name.trim().toLowerCase();
      const isMatchingRegistration = (row: any) => {
        const payloadRegId = row?.payload?.registration_id;
        if (typeof payloadRegId === "string" && payloadRegId.trim()) {
          return payloadRegId === p.registrationId;
        }
        if (row?.recipient_name && String(row.recipient_name).trim().toLowerCase() !== normalizedName) {
          return false;
        }
        return true;
      };

      // 1. Idempotency check: skip if an active pass dispatch is already queued or processing
      try {
        const activeRes = await supabase
          .from("communications_outbox")
          .select("id, payload, recipient_name")
          .eq("event_id", eventId)
          .ilike("recipient_email", normalizedEmail)
          .eq("template_type", "ticket_pass")
          .in("status", ["queued", "processing"])
          .limit(1)
          .maybeSingle();

        if (activeRes?.error) {
          console.warn("[batchRedispatchPassesAction] Active outbox check warning:", activeRes.error.message);
        }

        if (activeRes?.data && isMatchingRegistration(activeRes.data)) {
          skippedCount++;
          results.push({
            email: p.email,
            status: "skipped",
            reason: "Pass dispatch is already queued or in progress.",
          });
          continue;
        }
      } catch (err: any) {
        console.warn("[batchRedispatchPassesAction] Active outbox lookup failed:", err?.message || err);
      }

      // 2. Resolve existing live_ticket_url or issue a new ticket ONLY when none exists
      let liveTicketUrl: string | undefined;
      let ticketNumber = p.ticketNumber || `TKT-${p.registrationId.replace(/^REG-/, "")}`;

      try {
        const existingPassRes = await supabase
          .from("communications_outbox")
          .select("payload, recipient_name")
          .eq("event_id", eventId)
          .ilike("recipient_email", normalizedEmail)
          .eq("template_type", "ticket_pass")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (existingPassRes?.error) {
          console.warn("[batchRedispatchPassesAction] Prior pass lookup warning:", existingPassRes.error.message);
        }

        if (existingPassRes?.data && isMatchingRegistration(existingPassRes.data)) {
          const storedUrl = (existingPassRes.data.payload as any)?.live_ticket_url;
          if (typeof storedUrl === "string" && storedUrl.trim()) {
            liveTicketUrl = storedUrl.trim();
          }
        }
      } catch (err: any) {
        console.warn("[batchRedispatchPassesAction] Prior pass lookup failed:", err?.message || err);
      }

      if (!(p as any).ticketId && !p.ticketNumber && !liveTicketUrl) {
        const { rawToken, tokenHash } = generateTicketBearerToken();
        const ticketRes = await SketchRepository.issueOrReconcileTicket({
          registrationId: p.id,
          bearerTokenHash: tokenHash,
          ticketNumber,
        });

        if (!ticketRes.success) {
          failedCount++;
          results.push({
            email: p.email,
            status: "failed",
            reason: ticketRes.message || "Failed to issue ticket for participant.",
          });
          continue;
        }

        if (ticketRes.ticketNumber) {
          ticketNumber = ticketRes.ticketNumber;
        }

        // Only bind rawToken if DB confirmed a brand new ticket was created (never forge URL for existing hash)
        if (!ticketRes.isExisting) {
          liveTicketUrl = `${appUrl}/tickets/${rawToken}`;
        }
      }

      if (!liveTicketUrl) {
        failedCount++;
        results.push({
          email: p.email,
          status: "failed",
          reason: "Existing ticket bearer token cannot be recovered; rotate ticket explicitly to issue a new pass link.",
        });
        continue;
      }

      let qrCodeDataUrl: string | undefined;
      try {
        qrCodeDataUrl = await QRCode.toDataURL(liveTicketUrl, {
          margin: 1,
          width: 200,
          color: { dark: "#17191C", light: "#FFFFFF" },
        });
      } catch {
        // non-critical
      }

      const passPayload = {
        event_title: event.title,
        venue: event.venue || "Campus Venue",
        start_date: event.startDate,
        registration_id: p.registrationId,
        qr_credential_id: p.qrCredentialId,
        ticket_number: ticketNumber,
        live_ticket_url: liveTicketUrl,
        qr_code_data_url: qrCodeDataUrl,
        team_name: p.teamName,
      };

      const insertRes = await supabase.from("communications_outbox").insert({
        event_id: eventId,
        recipient_email: p.email,
        recipient_name: p.name,
        subject: `Official Admission Pass: ${event.title}`,
        template_type: "ticket_pass",
        payload: passPayload,
        status: "queued",
        attempts: 0,
        scheduled_at: new Date().toISOString(),
      });

      if (insertRes?.error) {
        failedCount++;
        results.push({
          email: p.email,
          status: "failed",
          reason: insertRes.error.message || "Outbox insert failed.",
        });
        continue;
      }

      succeededCount++;
      results.push({ email: p.email, status: "queued" });
    }

    // Trigger outbox worker only when at least one new job was persisted
    if (succeededCount > 0) {
      try {
        const worker = new EmailOutboxWorker();
        await worker.processBatch(Math.max(succeededCount, 10));
      } catch (workerErr: any) {
        console.error("[batchRedispatchPassesAction] Outbox batch worker exception:", workerErr?.message);
      }
    }

    if (succeededCount === 0 && failedCount > 0) {
      return {
        success: false,
        error: "OUTBOX_INSERT_FAILED",
        message:
          results.find((r) => r.status === "failed")?.reason ||
          `Failed to dispatch event passes for ${failedCount} attendee(s).`,
      };
    }

    revalidatePath(`/events/${eventId}`);
    revalidatePath("/communications");

    const summaryMessage =
      failedCount > 0
        ? `Dispatched ${succeededCount} pass(es); ${failedCount} failed and ${skippedCount} skipped.`
        : skippedCount > 0 && succeededCount === 0
        ? `All ${skippedCount} pass dispatch(es) are already queued or processing.`
        : `Successfully dispatched official pass to ${succeededCount} attendee(s).`;

    return {
      success: true,
      data: {
        dispatchedCount: succeededCount,
        succeededCount,
        skippedCount,
        failedCount,
        results,
        message: summaryMessage,
      },
      message: summaryMessage,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : "Internal server error";
    console.error("[batchRedispatchPassesAction] Failure:", errorMessage);
    return {
      success: false,
      error: "REDISPATCH_FAILED",
      message: errorMessage || "Failed to re-dispatch event passes.",
    };
  }
}
