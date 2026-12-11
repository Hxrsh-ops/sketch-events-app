import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
import { resetAppEnvCache } from "@/lib/env";
import { SketchRepository } from "@/lib/supabase/repository";
import { updateEventAction } from "@/app/actions/event-actions";
import { registerForEventAction, validateAndProcessRegistration } from "@/app/actions/registration-actions";
import { batchRedispatchPassesAction } from "@/app/actions/communication-actions";
import { isValidUuid, isValidPublicRegistrationId } from "@/lib/validations/identifiers";
import { HeroCardConfigSchema, UpdateEventSchema } from "@/lib/validations/event-schemas";
import * as canonicalSchemas from "@/lib/validations/registration-schemas";
import * as legacySchemas from "@/lib/registration-schemas";
import { getEventBySlugOrId } from "@/lib/registration-store";
import { subscribeToActiveCertificateDesign, CERTIFICATE_TEMPLATE_STORAGE_KEY } from "@/lib/certificate/certificate-store";
import * as sessionModule from "@/lib/auth/session";
import * as serverSupabaseModule from "@/lib/supabase/server";

describe("Data Integrity & Server Reliability Remediation Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetAppEnvCache();
    process.env = { ...originalEnv };
    process.env.APP_MODE = "preview";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    vi.restoreAllMocks();
  });

  it("1. Preserves omitted posterUrl/heroImage/directoryImage during partial event updates", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    resetAppEnvCache();

    vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
      isAuthenticated: true,
      isAdmin: true,
      isPreview: false,
      user: { id: "adm-1", name: "Admin", email: "admin@sketch.test", role: "master_admin" },
    });
    vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

    const updateSpy = vi.spyOn(SketchRepository, "updateEvent").mockResolvedValue({
      id: "77777777-7777-7777-7777-777777770001",
      slug: "partial-evt",
      title: "Updated Title",
      category: "Workshop",
      shortDescription: "Desc",
      description: "Long desc",
      posterUrl: "https://cdn.example.com/poster.jpg",
      heroImage: "https://cdn.example.com/hero.jpg",
      directoryImage: "https://cdn.example.com/dir.jpg",
      startDate: "2027-02-01T10:00:00Z",
      endDate: "2027-02-01T15:00:00Z",
      venue: "Hall A",
      venueMode: "in-person",
      capacity: 100,
      registeredCount: 0,
      checkedInCount: 0,
      lifecycle: "published",
      registrationState: "open",
      hasTeams: false,
      hasRounds: false,
      featured: false,
    });

    await updateEventAction({
      id: "77777777-7777-7777-7777-777777770001",
      title: "Updated Title",
    });

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const passedPayload = updateSpy.mock.calls[0][1];
    expect(passedPayload.posterUrl).toBeUndefined();
    expect(passedPayload.heroImage).toBeUndefined();
    expect(passedPayload.directoryImage).toBeUndefined();

    // Explicit null clears images
    await updateEventAction({
      id: "77777777-7777-7777-7777-777777770001",
      posterUrl: null,
      heroImage: "",
    });
    const explicitClearPayload = updateSpy.mock.calls[1][1];
    expect(explicitClearPayload.posterUrl).toBeNull();
    expect(explicitClearPayload.heroImage).toBeNull();
    expect(explicitClearPayload.directoryImage).toBeUndefined();
  });

  it("2. Cancels registrations safely by UUID or REG-ID, rejects unsafe filter injection & cross-event IDs, and prevents double-decrement", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    resetAppEnvCache();

    const evtId = "77777777-7777-7777-7777-777777770001";
    const otherEvtId = "77777777-7777-7777-7777-777777770099";
    const regUuid = "88888888-8888-8888-8888-888888880001";

    let regStatus = "registered";
    let eventCount = 5;
    let lookupColumnForSelect = "";
    let orCalled = false;

    const mockSupabase: any = {
      from: (table: string) => {
        if (table === "registrations") {
          let eqFilters: Record<string, string> = {};
          let neqStatus: string | null = null;
          let isUpdate = false;
          const builder: any = {
            select: () => builder,
            or: () => {
              orCalled = true;
              return builder;
            },
            eq: (col: string, val: string) => {
              eqFilters[col] = val;
              if (!isUpdate && (col === "id" || col === "registration_id")) {
                lookupColumnForSelect = col;
              }
              return builder;
            },
            neq: (col: string, val: string) => {
              if (col === "status") neqStatus = val;
              return builder;
            },
            update: (payload: any) => {
              isUpdate = Boolean(payload?.status === "cancelled");
              return builder;
            },
            maybeSingle: async () => {
              const matchesId = eqFilters.id === regUuid || eqFilters.registration_id === "REG-2026-8812";
              const matchesEvt = !eqFilters.event_id || eqFilters.event_id === evtId;
              if (!matchesId || !matchesEvt) return { data: null, error: null };
              return {
                data: {
                  id: regUuid,
                  registration_id: "REG-2026-8812",
                  event_id: evtId,
                  status: regStatus,
                  attendee_name: "Alice",
                  email: "alice@sketch.test",
                },
                error: null,
              };
            },
            then: undefined,
          };
          const origSelect = builder.select;
          builder.select = () => {
            if (isUpdate) {
              return Promise.resolve().then(() => {
                if (neqStatus === "cancelled" && regStatus === "cancelled") {
                  return { data: [], error: null };
                }
                regStatus = "cancelled";
                return { data: [{ id: regUuid }], error: null };
              });
            }
            return origSelect();
          };
          return builder;
        }
        if (table === "tickets") {
          const b: any = { update: () => b, eq: async () => ({ error: null }) };
          return b;
        }
        if (table === "events") {
          let isUpdate = false;
          let expectedCount: number | undefined;
          const b: any = {
            select: () =>
              isUpdate
                ? Promise.resolve({ data: [{ id: evtId }], error: null })
                : b,
            eq: (col: string, val: any) => {
              if (col === "registered_count") expectedCount = val;
              return b;
            },
            update: (payload: any) => {
              isUpdate = true;
              eventCount = payload.registered_count;
              return b;
            },
            single: async () => ({ data: { registered_count: eventCount }, error: null }),
          };
          void expectedCount;
          return b;
        }
        return { insert: async () => ({ error: null }) };
      },
    };

    vi.spyOn(serverSupabaseModule, "createAdminClient").mockReturnValue(mockSupabase);
    vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

    // Unsafe injection attempt rejected before querying DB
    const injRes = await SketchRepository.cancelRegistration({
      registrationIdOrUid: "x,status.eq.registered",
    });
    expect(injRes.success).toBe(false);
    expect(orCalled).toBe(false);

    // Wrong event scope rejected
    const wrongScope = await SketchRepository.cancelRegistration({
      registrationIdOrUid: regUuid,
      eventId: otherEvtId,
    });
    expect(wrongScope.success).toBe(false);
    expect(eventCount).toBe(5);

    // Cancel by REG-... ID succeeds & uses exact registration_id filter (never .or)
    const regCancel = await SketchRepository.cancelRegistration({
      registrationIdOrUid: "REG-2026-8812",
      eventId: evtId,
    });
    expect(regCancel.success).toBe(true);
    expect(lookupColumnForSelect).toBe("registration_id");
    expect(orCalled).toBe(false);
    expect(eventCount).toBe(4);

    // Concurrent/repeated cancellations do NOT decrement count a second time
    const [r1, r2] = await Promise.all([
      SketchRepository.cancelRegistration({ registrationIdOrUid: regUuid, eventId: evtId }),
      SketchRepository.cancelRegistration({ registrationIdOrUid: regUuid, eventId: evtId }),
    ]);
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(eventCount).toBe(4);
  });

  it("3. setEventLifecycle returns a complete mapped EventItem even on no-op transitions", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    resetAppEnvCache();

    let selectedCols = "";
    const fullRow = {
      id: "77777777-7777-7777-7777-777777770001",
      slug: "full-event",
      title: "Full Mapped Event",
      category: "Workshop",
      short_description: "Short",
      description: "Full description",
      poster_url: "https://cdn.example.com/poster.png",
      hero_image: null,
      hero_image_focal_point: "center",
      directory_image: null,
      directory_image_focal_point: "center",
      start_date: "2027-02-01T10:00:00Z",
      end_date: "2027-02-01T15:00:00Z",
      venue: "Studio 1",
      venue_mode: "in-person",
      capacity: 120,
      registered_count: 15,
      checked_in_count: 3,
      lifecycle: "published",
      registration_state: "open",
      has_teams: false,
      min_team_size: null,
      max_team_size: null,
      has_rounds: false,
      featured: true,
      contact_email: "host@sketch.test",
      contact_phone: null,
      community_link: null,
      hero_card_config: { kicker: "FEATURED", showMascot: true },
      registration_form: { version: 1, sections: [] },
    };

    const mockSupabase: any = {
      from: () => ({
        select: (cols: string) => {
          selectedCols = cols;
          return {
            eq: () => ({
              single: async () => ({ data: fullRow, error: null }),
            }),
          };
        },
      }),
    };
    vi.spyOn(serverSupabaseModule, "createAdminClient").mockReturnValue(mockSupabase);

    const result = await SketchRepository.setEventLifecycle(fullRow.id, "published");
    expect(selectedCols).toBe("*");
    expect(result.title).toBe("Full Mapped Event");
    expect(result.slug).toBe("full-event");
    expect(result.venue).toBe("Studio 1");
    expect(result.posterUrl).toBe("https://cdn.example.com/poster.png");
    expect(result.heroCardConfig).toEqual({ kicker: "FEATURED", showMascot: true });
  });

  it("4. Certificates support distinct recipients sharing an email and deduplicate identical batch entries with collision-resistant IDs", async () => {
    vi.spyOn(SketchRepository, "listEvents").mockResolvedValue([
      {
        id: "evt-shared",
        slug: "shared-email-event",
        title: "Shared Email Workshop",
        category: "Workshop",
        shortDescription: "Test",
        description: "Test",
        posterUrl: "",
        startDate: "2027-02-01T10:00:00Z",
        endDate: "2027-02-01T14:00:00Z",
        venue: "Lab 1",
        venueMode: "in-person",
        capacity: 50,
        registeredCount: 3,
        checkedInCount: 3,
        lifecycle: "completed",
        registrationState: "closed",
        hasTeams: false,
        hasRounds: false,
      },
    ]);
    vi.spyOn(SketchRepository, "listCertificates").mockResolvedValue([]);
    vi.spyOn(SketchRepository, "listParticipants").mockResolvedValue([
      {
        id: "p-1",
        registrationId: "REG-2026-0001",
        eventId: "evt-shared",
        eventTitle: "Shared Email Workshop",
        name: "Alice Kumar",
        email: "shared@college.edu",
        registeredAt: "2027-02-01T09:00:00Z",
        status: "registered",
        attendanceStatus: "checked_in",
        qrCredentialId: "qr-1",
      },
      {
        id: "p-2",
        registrationId: "REG-2026-0002",
        eventId: "evt-shared",
        eventTitle: "Shared Email Workshop",
        name: "Bob Kumar",
        email: "shared@college.edu",
        registeredAt: "2027-02-01T09:05:00Z",
        status: "registered",
        attendanceStatus: "checked_in",
        qrCredentialId: "qr-2",
      },
      // Duplicate entry of Alice Kumar in the same batch should be deduplicated
      {
        id: "p-3",
        registrationId: "REG-2026-0003",
        eventId: "evt-shared",
        eventTitle: "Shared Email Workshop",
        name: "Alice Kumar",
        email: "shared@college.edu",
        registeredAt: "2027-02-01T09:06:00Z",
        status: "registered",
        attendanceStatus: "checked_in",
        qrCredentialId: "qr-3",
      },
    ]);
    vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

    const batchRes = await SketchRepository.batchIssueCertificates({ eventId: "evt-shared" });
    expect(batchRes.issuedCount).toBe(2);
    expect(batchRes.certificates.map((c) => c.recipientName)).toEqual(["Alice Kumar", "Bob Kumar"]);
    expect(batchRes.certificates[0].certificateNumber).toMatch(/^SKETCH-CERT-\d{4}-\d{8}$/);
    expect(batchRes.certificates[0].certificateNumber).not.toBe(batchRes.certificates[1].certificateNumber);
    expect(isValidUuid(batchRes.certificates[0].id)).toBe(true);
  });

  it("5. Preserves existing ticket bearer tokens on retry and handles outbox redispatch failures accurately", async () => {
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

    // Outbox redispatch reports DB failure accurately & never reports false success
    vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
      isAuthenticated: true,
      isAdmin: true,
      isPreview: false,
      user: { id: "adm-1", name: "Admin", email: "admin@sketch.test", role: "master_admin" },
    });
    vi.spyOn(SketchRepository, "listParticipants").mockResolvedValue([
      {
        id: "88888888-8888-8888-8888-888888880001",
        registrationId: "REG-2026-1001",
        eventId: evtId,
        eventTitle: "Token Stability Event",
        name: "Alice",
        email: "alice@sketch.test",
        registeredAt: new Date().toISOString(),
        status: "registered",
        attendanceStatus: "not_checked_in",
        qrCredentialId: "qr_1",
        ticketNumber: "TKT-2026-1001",
      },
      {
        id: "88888888-8888-8888-8888-888888880002",
        registrationId: "REG-2026-1002",
        eventId: evtId,
        eventTitle: "Token Stability Event",
        name: "Bob",
        email: "bob@sketch.test",
        registeredAt: new Date().toISOString(),
        status: "registered",
        attendanceStatus: "not_checked_in",
        qrCredentialId: "qr_2",
      },
    ]);
    vi.spyOn(SketchRepository, "issueOrReconcileTicket").mockResolvedValue({
      success: true,
      ticketId: "99999999-9999-9999-9999-999999990002",
      ticketNumber: "TKT-2026-1002",
      isExisting: false,
    });

    const failInsertSupabase: any = {
      from: () => ({
        select: () => ({
          eq: () => ({
            ilike: () => ({
              eq: () => ({
                in: () => ({
                  limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
                }),
                order: () => ({
                  limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
                }),
              }),
            }),
          }),
        }),
        insert: async () => ({ error: { message: "outbox insert failed" } }),
      }),
    };
    vi.spyOn(serverSupabaseModule, "createAdminClient").mockReturnValue(failInsertSupabase);

    const redispatchErr = await batchRedispatchPassesAction({ eventId: evtId });
    expect(redispatchErr.success).toBe(false);
    if (!redispatchErr.success) {
      expect(redispatchErr.error).toBe("OUTBOX_INSERT_FAILED");
    }

    // Two distinct participants sharing an email should not collide in outbox lookup
    vi.spyOn(SketchRepository, "listParticipants").mockResolvedValue([
      {
        id: "88888888-8888-8888-8888-888888880011",
        registrationId: "REG-2026-2001",
        eventId: evtId,
        eventTitle: "Token Stability Event",
        name: "Student One",
        email: "shared@sketch.test",
        registeredAt: new Date().toISOString(),
        status: "registered",
        attendanceStatus: "not_checked_in",
        qrCredentialId: "qr_11",
      },
      {
        id: "88888888-8888-8888-8888-888888880012",
        registrationId: "REG-2026-2002",
        eventId: evtId,
        eventTitle: "Token Stability Event",
        name: "Student Two",
        email: "shared@sketch.test",
        registeredAt: new Date().toISOString(),
        status: "registered",
        attendanceStatus: "not_checked_in",
        qrCredentialId: "qr_12",
      },
    ]);
    const insertedPayloads: any[] = [];
    const sharedEmailSupabase: any = {
      from: () => ({
        select: () => ({
          eq: () => ({
            ilike: () => ({
              eq: () => ({
                in: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: {
                        id: "job-1",
                        recipient_name: "Student One",
                        payload: { registration_id: "REG-2026-2001" },
                      },
                      error: null,
                    }),
                  }),
                }),
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: {
                        recipient_name: "Student One",
                        payload: {
                          registration_id: "REG-2026-2001",
                          live_ticket_url: "https://sketchhub.example/tickets/student-one-tok",
                        },
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
        insert: async (row: any) => {
          insertedPayloads.push(row.payload);
          return { error: null };
        },
      }),
    };
    vi.spyOn(serverSupabaseModule, "createAdminClient").mockReturnValue(sharedEmailSupabase);

    const sharedRes = await batchRedispatchPassesAction({ eventId: evtId });
    expect(sharedRes.success).toBe(true);
    if (sharedRes.success) {
      expect(sharedRes.data.skippedCount).toBe(1);
      expect(sharedRes.data.succeededCount).toBe(1);
    }
    expect(insertedPayloads).toHaveLength(1);
    expect(insertedPayloads[0].registration_id).toBe("REG-2026-2002");
    expect(insertedPayloads[0].live_ticket_url).not.toContain("student-one-tok");
  });

  it("7. Does not fall back to preview MOCK_EVENTS during production registration lookup", async () => {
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

  it("6. Consolidates registration schemas, validates UUIDs/heroCardConfig, fixes getEventBySlugOrId, and cleans up certificate listeners", () => {
    // Re-export points to identical canonical objects
    expect(legacySchemas.RegisterForEventInputSchema).toBe(canonicalSchemas.RegisterForEventInputSchema);
    expect(legacySchemas.registrationActionSchema).toBe(canonicalSchemas.registrationActionSchema);
    expect(legacySchemas.teamMemberSchema).toBe(canonicalSchemas.teamMemberSchema);

    // Seeded & RFC UUID validation
    expect(isValidUuid("77777777-7777-7777-7777-777777770001")).toBe(true);
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("00000000-0000-0000-0000-000000000000")).toBe(false);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("77777777-7777-7777-7777-777777770001,id.eq.1")).toBe(false);
    expect(isValidPublicRegistrationId("REG-2026-8812")).toBe(true);
    expect(isValidPublicRegistrationId("REG-2026-8812,status.eq.1")).toBe(false);

    // HeroCardConfig rejects unsafe javascript: URLs on both create and update schemas
    expect(HeroCardConfigSchema.safeParse({ polaroidUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(
      UpdateEventSchema.safeParse({
        id: "77777777-7777-7777-7777-777777770001",
        heroCardConfig: { polaroidUrl: "javascript:alert(1)" },
      }).success
    ).toBe(false);
    expect(
      UpdateEventSchema.safeParse({
        id: "77777777-7777-7777-7777-777777770001",
        heroCardConfig: { unknownField: "nope" },
      }).success
    ).toBe(false);
    expect(
      HeroCardConfigSchema.safeParse({
        kicker: "CAMPUS",
        polaroidUrl: "https://cdn.example.com/p.png",
        showMascot: true,
      }).success
    ).toBe(true);

    // getEventBySlugOrId returns undefined on non-matching input (never events[0])
    expect(getEventBySlugOrId("diet-code-2026")?.slug).toBe("diet-code-2026");
    expect(getEventBySlugOrId("nonexistent-event-slug-xyz")).toBeUndefined();
    expect(getEventBySlugOrId("")).toBeUndefined();

    // certificate-store cleans up both custom and storage event listeners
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
    (globalThis as any).window = mockWindow;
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
      delete (globalThis as any).window;
    }
  });
});
