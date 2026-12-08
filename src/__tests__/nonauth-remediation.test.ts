import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { resetAppEnvCache } from "@/lib/env";
import { SketchRepository } from "@/lib/supabase/repository";
import {
  registerForEventAction,
  validateAndProcessRegistration,
} from "@/app/actions/registration-actions";
import { isValidUuid, isValidPublicRegistrationId } from "@/lib/validations/identifiers";
import * as canonicalSchemas from "@/lib/validations/registration-schemas";
import * as legacySchemas from "@/lib/registration-schemas";
import {
  getEventBySlugOrId,
  cancelStoredRegistration,
  saveSubmission,
  saveEvent,
} from "@/lib/registration-store";
import {
  subscribeToActiveCertificateDesign,
  CERTIFICATE_TEMPLATE_STORAGE_KEY,
} from "@/lib/certificate/certificate-store";
import { MOCK_EVENTS } from "@/lib/mock-data";

describe("Isolated Non-Auth Security & Reliability Remediation Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetAppEnvCache();
    process.env = { ...originalEnv };
    process.env.APP_MODE = "preview";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    vi.restoreAllMocks();
  });

  it("1. Consolidates registration schemas, validates UUID/public registration IDs, and prevents filter injection", () => {
    expect(legacySchemas.RegisterForEventInputSchema).toBe(canonicalSchemas.RegisterForEventInputSchema);
    expect(legacySchemas.registrationActionSchema).toBe(canonicalSchemas.registrationActionSchema);
    expect(legacySchemas.teamMemberSchema).toBe(canonicalSchemas.teamMemberSchema);

    expect(isValidUuid("77777777-7777-7777-7777-777777770001")).toBe(true);
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("00000000-0000-0000-0000-000000000000")).toBe(false);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("77777777-7777-7777-7777-777777770001,id.eq.1")).toBe(false);

    expect(isValidPublicRegistrationId("REG-2026-8812")).toBe(true);
    expect(isValidPublicRegistrationId("REG-2026-8812,status.eq.1")).toBe(false);
  });

  it("2. Returns undefined for unmatched slugs/IDs and prevents double-decrement on preview registration cancellation", () => {
    expect(getEventBySlugOrId("diet-code-2026")?.slug).toBe("diet-code-2026");
    expect(getEventBySlugOrId("nonexistent-event-slug-xyz")).toBeUndefined();
    expect(getEventBySlugOrId("")).toBeUndefined();

    const storeData: Record<string, string> = {};
    const mockWindow = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      localStorage: {
        getItem: (k: string) => storeData[k] ?? null,
        setItem: (k: string, v: string) => {
          storeData[k] = v;
        },
        removeItem: (k: string) => {
          delete storeData[k];
        },
      },
    };
    (globalThis as unknown as { window?: typeof mockWindow }).window = mockWindow;
    try {
      const testEvent = { ...MOCK_EVENTS[0], id: "evt-cancel-test", slug: "cancel-test", registeredCount: 2 };
      saveEvent(testEvent);
      saveSubmission({
        id: "sub-1",
        registrationId: "REG-2026-4444",
        eventId: "evt-cancel-test",
        eventTitle: testEvent.title,
        submittedAt: new Date().toISOString(),
        mode: "individual",
        status: "registered",
        attendeeName: "Test User",
        email: "test@example.com",
        answers: {},
        schemaVersion: 1,
        qrCredentialId: "qr_4444",
        attendanceStatus: "not_checked_in",
      });

      expect(getEventBySlugOrId("evt-cancel-test")?.registeredCount).toBe(3);
      expect(cancelStoredRegistration("REG-2026-4444", "evt-cancel-test")).toBe(true);
      expect(getEventBySlugOrId("evt-cancel-test")?.registeredCount).toBe(2);
      // Second cancel must be a no-op and return false
      expect(cancelStoredRegistration("REG-2026-4444", "evt-cancel-test")).toBe(false);
      expect(getEventBySlugOrId("evt-cancel-test")?.registeredCount).toBe(2);
    } finally {
      delete (globalThis as unknown as { window?: typeof mockWindow }).window;
    }
  });

  it("3. Cleans up both custom and storage listeners on certificate design unsubscribe", () => {
    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const mockWindow = {
      addEventListener: (type: string, cb: EventListenerOrEventListenerObject) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: EventListenerOrEventListenerObject) => {
        listeners.get(type)?.delete(cb);
      },
      localStorage: { getItem: () => null },
    };
    (globalThis as unknown as { window?: typeof mockWindow }).window = mockWindow;
    try {
      const unsub1 = subscribeToActiveCertificateDesign(() => {});
      const unsub2 = subscribeToActiveCertificateDesign(() => {});
      expect(listeners.get("storage")?.size).toBe(2);
      unsub1();
      expect(listeners.get("storage")?.size).toBe(1);
      unsub2();
      expect(listeners.get("storage")?.size).toBe(0);
      void CERTIFICATE_TEMPLATE_STORAGE_KEY;
    } finally {
      delete (globalThis as unknown as { window?: typeof mockWindow }).window;
    }
  });

  it("4. Preserves existing ticket bearer tokens on duplicate registration retries", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    resetAppEnvCache();

    const evtId = "77777777-7777-7777-7777-777777770001";
    const rotateSpy = vi.spyOn(SketchRepository, "updateTicketBearerTokenHash");

    vi.spyOn(SketchRepository, "getEventById").mockResolvedValue({
      id: evtId,
      slug: "token-evt",
      title: "Token Stability Event",
      category: "Design",
      shortDescription: "Test",
      description: "Test",
      posterUrl: "",
      startDate: "2027-03-01T10:00:00Z",
      endDate: "2027-03-02T18:00:00Z",
      venue: "Studio",
      venueMode: "in-person",
      capacity: 100,
      registeredCount: 10,
      checkedInCount: 0,
      lifecycle: "published",
      registrationState: "open",
      hasTeams: false,
      hasRounds: false,
    });
    vi.spyOn(SketchRepository, "registerParticipant").mockResolvedValue({
      success: false,
      error: "ALREADY_REGISTERED",
      message: "Already registered",
    });
    vi.spyOn(SketchRepository, "getRegistrationByEventAndEmail").mockResolvedValue({
      id: "88888888-8888-8888-8888-888888880001",
      registrationId: "REG-2026-1001",
      eventId: evtId,
      attendeeName: "Alice",
      email: "alice@sketch.test",
      status: "registered",
      attendanceStatus: "not_checked_in",
      qrCredentialId: "qr_1",
      createdAt: new Date().toISOString(),
      ticketId: "99999999-9999-9999-9999-999999990001",
      ticketNumber: "TKT-2026-1001",
      bearerTokenHash: "existing-sha256-hash",
      liveTicketUrl: undefined,
    });

    const dupRes = await registerForEventAction({
      eventId: evtId,
      slug: "token-evt",
      mode: "individual",
      attendeeName: "Alice",
      email: "alice@sketch.test",
    });
    expect(dupRes.success).toBe(false);
    expect(rotateSpy).not.toHaveBeenCalled();
  });

  it("5. Does not fall back to preview MOCK_EVENTS during production registration lookup", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    resetAppEnvCache();

    vi.spyOn(SketchRepository, "getEventBySlug").mockResolvedValue(null);
    vi.spyOn(SketchRepository, "getEventById").mockResolvedValue(null);

    const missingRes = await validateAndProcessRegistration({
      eventSlug: "diet-code-2026",
      mode: "individual",
      attendeeName: "Prod User",
      email: "prod.user@srmist.edu.in",
    });
    expect(missingRes.success).toBe(false);
    expect(missingRes.error).toMatch(/event not found/i);
  });
});
