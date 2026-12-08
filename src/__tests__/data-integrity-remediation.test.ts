import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// 1. Identifiers & Schema Consolidation
// ---------------------------------------------------------------------------
import {
  isValidUuid,
  isValidPublicRegistrationId,
  uuidString,
} from "@/lib/validations/identifiers";
import * as LegacyRegSchemas from "@/lib/registration-schemas";
import * as CanonicalRegSchemas from "@/lib/validations/registration-schemas";

// ---------------------------------------------------------------------------
// 2. Client Stores
// ---------------------------------------------------------------------------
import {
  getEventBySlugOrId,
  saveSubmission,
  cancelStoredRegistration,
  getStoredEvents,
} from "@/lib/registration-store";
import {
  subscribeToActiveCertificateDesign,
  CERTIFICATE_TEMPLATE_EVENT,
} from "@/lib/certificate/certificate-store";

// ---------------------------------------------------------------------------
// 3. Mocked Server Dependencies for Actions & Repository Tests
// ---------------------------------------------------------------------------
const mockVerifyAdminSession = vi.fn();
const mockCreateClient = vi.fn();
const mockCreateAdminClient = vi.fn();
const mockHeaders = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  verifyAdminSession: (...args: any[]) => mockVerifyAdminSession(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: (...args: any[]) => mockCreateClient(...args),
  createAdminClient: (...args: any[]) => mockCreateAdminClient(...args),
}));

vi.mock("next/headers", () => ({
  headers: (...args: any[]) => mockHeaders(...args),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: any[]) => mockRevalidatePath(...args),
}));

vi.mock("@/lib/email/worker", () => ({
  EmailOutboxWorker: class {
    async processBatch() {
      return { claimed: 0, processed: 0, succeeded: 0, failed: 0, terminalFailures: 0 };
    }
    async processSingleJob() {
      return { claimed: 0, processed: 0, succeeded: 0, failed: 0, terminalFailures: 0 };
    }
  },
}));

import { SketchRepository } from "@/lib/supabase/repository";
import { updateEventAction } from "@/app/actions/event-actions";
import {
  registerForEventAction,
  validateAndProcessRegistration,
} from "@/app/actions/registration-actions";
import { batchRedispatchPassesAction } from "@/app/actions/communication-actions";

const SEEDED_EVENT_UUID = "77777777-7777-7777-7777-777777770001";
const SEEDED_REG_UUID_1 = "77777777-7777-7777-7777-777777770101";
const SEEDED_REG_UUID_2 = "77777777-7777-7777-7777-777777770102";

describe("Data Integrity & Launch Remediation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyAdminSession.mockResolvedValue({
      isAuthenticated: true,
      isPreview: false,
      user: {
        id: "77777777-7777-7777-7777-777777770999",
        email: "admin@sketch.org",
        name: "Admin",
        role: "master_admin",
      },
    });
    mockHeaders.mockResolvedValue(new Headers());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // 1. Identifier Validators
  // =========================================================================
  describe("identifiers.ts", () => {
    it("accepts deterministic seeded UUIDs and RFC 4122 UUIDs", () => {
      expect(isValidUuid(SEEDED_EVENT_UUID)).toBe(true);
      expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    });

    it("rejects nil UUID, whitespace-padded strings, and PostgREST filter-injection payloads", () => {
      expect(isValidUuid("00000000-0000-0000-0000-000000000000")).toBe(false);
      expect(isValidUuid(` ${SEEDED_EVENT_UUID} `)).toBe(false);
      expect(isValidUuid(`${SEEDED_EVENT_UUID},id.eq.1`)).toBe(false);
      expect(isValidUuid("REG-2026-8812")).toBe(false);
      expect(isValidUuid(null)).toBe(false);

      expect(uuidString().safeParse(SEEDED_EVENT_UUID).success).toBe(true);
      expect(uuidString().safeParse("00000000-0000-0000-0000-000000000000").success).toBe(false);
    });

    it("validates public registration IDs and rejects injection payloads", () => {
      expect(isValidPublicRegistrationId("REG-2026-8812")).toBe(true);
      expect(isValidPublicRegistrationId("REG-2026-8812-M1")).toBe(true);
      expect(isValidPublicRegistrationId("REG-2026-8812,status.eq.cancelled")).toBe(false);
      expect(isValidPublicRegistrationId(" REG-2026-8812 ")).toBe(false);
    });
  });

  // =========================================================================
  // 2. Schema Consolidation
  // =========================================================================
  describe("registration-schemas consolidation", () => {
    it("re-exports canonical schemas with zero drift", () => {
      expect(LegacyRegSchemas.RegisterForEventInputSchema).toBe(
        CanonicalRegSchemas.RegisterForEventInputSchema
      );
      expect(LegacyRegSchemas.registrationActionSchema).toBe(
        CanonicalRegSchemas.registrationActionSchema
      );
      expect(LegacyRegSchemas.teamMemberSchema).toBe(
        CanonicalRegSchemas.teamMemberSchema
      );
    });
  });

  // =========================================================================
  // 3 & 4. event-actions.ts partial update & heroCardConfig persistence
  // =========================================================================
  describe("updateEventAction partial update & heroCardConfig", () => {
    it("does not overwrite omitted posterUrl, heroImage, or directoryImage with null and preserves heroCardConfig", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      const updateSpy = vi.spyOn(SketchRepository, "updateEvent").mockResolvedValue({
        id: SEEDED_EVENT_UUID,
        slug: "test-event",
        title: "Updated Title",
        category: "Workshop",
        shortDescription: "Short",
        description: "Desc",
        posterUrl: "/existing-poster.png",
        startDate: "2026-05-01T10:00:00Z",
        endDate: "2026-05-01T12:00:00Z",
        venue: "Main Hall",
        venueMode: "in-person",
        capacity: 100,
        registeredCount: 0,
        checkedInCount: 0,
        lifecycle: "published",
        registrationState: "open",
        hasTeams: false,
        hasRounds: false,
        featured: false,
        heroCardConfig: { theme: "cyber", accentColor: "#E2B857" } as any,
      });
      vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

      const res = await updateEventAction({
        id: SEEDED_EVENT_UUID,
        title: "Updated Title",
        heroCardConfig: { theme: "cyber", accentColor: "#E2B857" },
      });

      expect(res.success).toBe(true);
      expect(updateSpy).toHaveBeenCalledTimes(1);
      const passedPayload = updateSpy.mock.calls[0][1];
      expect(passedPayload).not.toHaveProperty("posterUrl");
      expect(passedPayload).not.toHaveProperty("heroImage");
      expect(passedPayload).not.toHaveProperty("directoryImage");
      expect(passedPayload.heroCardConfig).toEqual({ theme: "cyber", accentColor: "#E2B857" });
    });
  });

  // =========================================================================
  // 5. Repository fixes (heroCardConfig, cancelRegistration, setEventLifecycle, certificates)
  // =========================================================================
  describe("SketchRepository remediation", () => {
    it("maps hero_card_config in setEventLifecycle no-op branch with select('*')", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      const selectSpy = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: SEEDED_EVENT_UUID,
              slug: "sketch-design-jam",
              title: "Design Jam",
              category: "hackathon",
              short_description: "Short",
              description: "Full desc",
              poster_url: "/poster.png",
              hero_image: null,
              hero_image_focal_point: "center",
              directory_image: null,
              directory_image_focal_point: "center",
              start_date: "2026-06-01T09:00:00Z",
              end_date: "2026-06-01T18:00:00Z",
              venue: "Studio A",
              venue_mode: "in-person",
              capacity: 50,
              registered_count: 10,
              checked_in_count: 5,
              lifecycle: "published",
              registration_state: "open",
              has_teams: false,
              min_team_size: null,
              max_team_size: null,
              has_rounds: false,
              featured: true,
              contact_email: null,
              contact_phone: null,
              community_link: null,
              hero_card_config: { variant: "glass", accent: "#FF5500" },
              registration_form: { version: 1, sections: [] },
            },
            error: null,
          }),
        }),
      });

      mockCreateAdminClient.mockReturnValue({
        from: vi.fn().mockReturnValue({ select: selectSpy }),
      });

      const event = await SketchRepository.setEventLifecycle(SEEDED_EVENT_UUID, "published");
      expect(selectSpy).toHaveBeenCalledWith("*");
      expect(event.title).toBe("Design Jam");
      expect(event.slug).toBe("sketch-design-jam");
      expect(event.heroCardConfig).toEqual({ variant: "glass", accent: "#FF5500" });
    });

    it("cancelRegistration branches on public REG-... ID without UUID .or() and scopes by eventId", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

      const rpcMock = vi.fn().mockResolvedValue({
        data: {
          success: true,
          already_cancelled: false,
          id: SEEDED_REG_UUID_1,
          registration_id: "REG-2026-8812",
          event_id: SEEDED_EVENT_UUID,
          attendee_name: "Ada Lovelace",
          email: "ada@example.com",
        },
        error: null,
      });

      mockCreateAdminClient.mockReturnValue({ rpc: rpcMock });

      const result = await SketchRepository.cancelRegistration({
        registrationIdOrUid: "REG-2026-8812",
        eventId: SEEDED_EVENT_UUID,
      });

      expect(result.success).toBe(true);
      expect(rpcMock).toHaveBeenCalledWith("cancel_registration_atomic", {
        p_registration_uuid: null,
        p_public_registration_id: "REG-2026-8812",
        p_event_id: SEEDED_EVENT_UUID,
      });
    });

    it("cancelRegistration rejects PostgREST filter-injection payloads", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      const result = await SketchRepository.cancelRegistration({
        registrationIdOrUid: "REG-2026-8812,id.eq.1",
      });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/invalid/i);
    });

    it("batchIssueCertificates supports allowSharedEmail attendees with distinct registrationIds and dynamic year", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);
      vi.spyOn(SketchRepository, "listParticipants").mockResolvedValue([
        {
          id: SEEDED_REG_UUID_1,
          registrationId: "REG-2026-0001",
          eventId: SEEDED_EVENT_UUID,
          eventTitle: "Shared Email Event",
          name: "Student One",
          email: "shared@college.edu",
          status: "registered",
          attendanceStatus: "checked_in",
          qrCredentialId: "qr_1",
          registeredAt: "2026-01-01T00:00:00Z",
        },
        {
          id: SEEDED_REG_UUID_2,
          registrationId: "REG-2026-0002",
          eventId: SEEDED_EVENT_UUID,
          eventTitle: "Shared Email Event",
          name: "Student Two",
          email: "shared@college.edu",
          status: "registered",
          attendanceStatus: "checked_in",
          qrCredentialId: "qr_2",
          registeredAt: "2026-01-01T00:00:00Z",
        },
      ]);
      vi.spyOn(SketchRepository, "listEvents").mockResolvedValue([
        { id: SEEDED_EVENT_UUID, title: "Shared Email Event" } as any,
      ]);

      const insertedCerts: any[] = [];
      mockCreateAdminClient.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "certificates") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
              insert: vi.fn(async (rows: any[]) => {
                insertedCerts.push(...rows);
                return { error: null };
              }),
            };
          }
          return {
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }),
      });

      const res = await SketchRepository.batchIssueCertificates({
        eventId: SEEDED_EVENT_UUID,
      });

      expect(res.issuedCount).toBe(2);
      expect(insertedCerts).toHaveLength(2);
      expect(insertedCerts.map((c) => c.registration_id)).toEqual([
        SEEDED_REG_UUID_1,
        SEEDED_REG_UUID_2,
      ]);
      const expectedYear = String(new Date().getFullYear());
      expect(res.certificates[0].certificateNumber).toContain(`SKETCH-CERT-${expectedYear}-`);
    });

    it("00011_launch_remediation.sql defines hero_card_config, certificate registration_id unique index, and cancel_registration_atomic RPC", () => {
      const sqlPath = path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "00011_launch_remediation.sql"
      );
      const sql = fs.readFileSync(sqlPath, "utf-8");
      expect(sql).toContain("ADD COLUMN IF NOT EXISTS hero_card_config jsonb");
      expect(sql).toContain("idx_certificates_registration_issued_unique");
      expect(sql).toContain("CREATE OR REPLACE FUNCTION public.cancel_registration_atomic");
    });
  });

  // =========================================================================
  // 6. registration-actions.ts: preserve ticket bearer token hash & no mock fallback in prod
  // =========================================================================
  describe("registration-actions.ts remediation", () => {
    it("preserves existing ticket_bearer_token_hash on duplicate registration retry", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      vi.spyOn(SketchRepository, "getEventById").mockResolvedValue({
        id: SEEDED_EVENT_UUID,
        slug: "test-event",
        title: "Test Event",
        category: "Workshop",
        shortDescription: "",
        description: "",
        posterUrl: "",
        startDate: "2026-01-01T00:00:00Z",
        endDate: "2099-01-01T00:00:00Z",
        venue: "Hall",
        venueMode: "in-person",
        capacity: 100,
        registeredCount: 1,
        checkedInCount: 0,
        lifecycle: "published",
        registrationState: "open",
        hasTeams: false,
        hasRounds: false,
        featured: false,
      });
      vi.spyOn(SketchRepository, "registerParticipant").mockResolvedValue({
        success: false,
        error: "ALREADY_REGISTERED",
      });
      vi.spyOn(SketchRepository, "getRegistrationByEventAndEmail").mockResolvedValue({
        id: SEEDED_REG_UUID_1,
        registrationId: "REG-2026-1111",
        eventId: SEEDED_EVENT_UUID,
        attendeeName: "Existing User",
        email: "existing@example.com",
        status: "registered",
        attendanceStatus: "not_checked_in",
        qrCredentialId: "qr_1",
        createdAt: "2026-01-01T00:00:00Z",
        ticketId: "tkt-existing-1",
        ticketNumber: "TKT-2026-1111",
        bearerTokenHash: "existing_hash_must_not_change",
        liveTicketUrl: undefined,
      });
      const rotateSpy = vi.spyOn(SketchRepository, "updateTicketBearerTokenHash");
      const issueSpy = vi.spyOn(SketchRepository, "issueOrReconcileTicket");

      const res = await registerForEventAction({
        eventId: SEEDED_EVENT_UUID,
        mode: "individual",
        attendeeName: "Existing User",
        email: "existing@example.com",
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error).toBe("ALREADY_REGISTERED");
      }
      expect(rotateSpy).not.toHaveBeenCalled();
      expect(issueSpy).not.toHaveBeenCalled();
    });

    it("validateAndProcessRegistration never falls back to MOCK_EVENTS in production", async () => {
      vi.spyOn(SketchRepository, "isPreview").mockReturnValue(false);
      vi.spyOn(SketchRepository, "getEventBySlug").mockResolvedValue(null);
      vi.spyOn(SketchRepository, "getEventById").mockResolvedValue(null);

      const res = await validateAndProcessRegistration({
        eventSlug: "sketch-2026-design-jam",
        mode: "individual",
        attendeeName: "Prod User",
        email: "prod@example.com",
      });

      expect(res.success).toBe(false);
      expect(res.error).toContain("Event not found");
    });
  });

  // =========================================================================
  // 7. communication-actions.ts: check insert error & shared-email registrationId lookup
  // =========================================================================
  describe("batchRedispatchPassesAction remediation", () => {
    it("matches by registrationId for shared-email attendees and returns failure if communications_outbox.insert errors", async () => {
      vi.spyOn(SketchRepository, "getEventById").mockResolvedValue({
        id: SEEDED_EVENT_UUID,
        title: "Shared Email Event",
        venue: "Main Hall",
        startDate: "2026-06-01T10:00:00Z",
      } as any);

      vi.spyOn(SketchRepository, "listParticipants").mockResolvedValue([
        {
          id: SEEDED_REG_UUID_1,
          registrationId: "REG-2026-0001",
          eventId: SEEDED_EVENT_UUID,
          eventTitle: "Shared Email Event",
          name: "Student One",
          email: "shared@college.edu",
          status: "registered",
          attendanceStatus: "not_checked_in",
          qrCredentialId: "qr_1",
          registeredAt: "2026-01-01T00:00:00Z",
        },
        {
          id: SEEDED_REG_UUID_2,
          registrationId: "REG-2026-0002",
          eventId: SEEDED_EVENT_UUID,
          eventTitle: "Shared Email Event",
          name: "Student Two",
          email: "shared@college.edu",
          status: "registered",
          attendanceStatus: "not_checked_in",
          qrCredentialId: "qr_2",
          registeredAt: "2026-01-01T00:00:00Z",
        },
      ]);

      const issueTicketSpy = vi
        .spyOn(SketchRepository, "issueOrReconcileTicket")
        .mockResolvedValue({ success: true, ticketId: "tkt-1", ticketNumber: "TKT-2026-0002" });

      mockCreateAdminClient.mockReturnValue({
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockResolvedValue({
            error: { message: "outbox insert constraint violation" },
          }),
        }),
      });

      const res = await batchRedispatchPassesAction({
        eventId: SEEDED_EVENT_UUID,
        registrationId: "REG-2026-0002",
      });

      expect(issueTicketSpy).toHaveBeenCalledTimes(1);
      expect(issueTicketSpy).toHaveBeenCalledWith(
        expect.objectContaining({ registrationId: SEEDED_REG_UUID_2 })
      );
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error).toBe("OUTBOX_INSERT_FAILED");
      }
    });
  });

  // =========================================================================
  // 8. Client Stores
  // =========================================================================
  describe("Client stores remediation", () => {
    it("getEventBySlugOrId returns undefined on no match (never events[0])", () => {
      expect(getEventBySlugOrId("nonexistent-event-slug-xyz")).toBeUndefined();
      expect(getEventBySlugOrId("")).toBeUndefined();
    });

    it("cancelStoredRegistration prevents double-decrement on repeated calls", () => {
      const targetEvent = getStoredEvents()[0];
      const beforeCount = targetEvent.registeredCount;
      const regId = `REG-TEST-${Date.now()}`;

      saveSubmission({
        id: `sub-${Date.now()}`,
        registrationId: regId,
        eventId: targetEvent.id,
        eventTitle: targetEvent.title,
        submittedAt: new Date().toISOString(),
        mode: "individual",
        status: "registered",
        attendeeName: "Cancel Test",
        email: "cancel-test@example.com",
        answers: {},
        schemaVersion: 1,
        qrCredentialId: "qr_cancel_test",
        attendanceStatus: "not_checked_in",
      });

      const afterAdd = getStoredEvents().find((e) => e.id === targetEvent.id)!.registeredCount;
      expect(afterAdd).toBe(beforeCount + 1);

      expect(cancelStoredRegistration(regId)).toBe(true);
      const afterFirstCancel = getStoredEvents().find((e) => e.id === targetEvent.id)!.registeredCount;
      expect(afterFirstCancel).toBe(beforeCount);

      // Second call must return false and NOT decrement again
      expect(cancelStoredRegistration(regId)).toBe(false);
      const afterSecondCancel = getStoredEvents().find((e) => e.id === targetEvent.id)!.registeredCount;
      expect(afterSecondCancel).toBe(beforeCount);
    });

    it("certificate-store unsubscribes both custom and window storage listeners", () => {
      const listeners: Record<string, Set<EventListenerOrEventListenerObject>> = {
        [CERTIFICATE_TEMPLATE_EVENT]: new Set(),
        storage: new Set(),
      };
      const fakeWindow = {
        addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
          listeners[type]?.add(fn);
        },
        removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
          listeners[type]?.delete(fn);
        },
      };
      vi.stubGlobal("window", fakeWindow);

      const unsubscribe = subscribeToActiveCertificateDesign(() => {});
      expect(listeners[CERTIFICATE_TEMPLATE_EVENT].size).toBe(1);
      expect(listeners.storage.size).toBe(1);

      unsubscribe();
      expect(listeners[CERTIFICATE_TEMPLATE_EVENT].size).toBe(0);
      expect(listeners.storage.size).toBe(0);

      vi.unstubAllGlobals();
    });
  });
});
