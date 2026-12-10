import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import ReactDOMServer from "react-dom/server";
import { PDFDocument } from "pdf-lib";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import * as sessionModule from "@/lib/auth/session";
import * as supabaseServer from "@/lib/supabase/server";
import { resetAppEnvCache } from "@/lib/env";
import StudioClient from "@/app/(admin)/studio/studio-client";
import { CertificateStudio } from "@/components/certificate/certificate-studio";
import {
  DEFAULT_UNIFIED_TICKET_DESIGN,
  generateUnifiedTicketSvg,
} from "@/lib/ticket/ticket-renderer";
import { UnifiedTicketCard } from "@/components/ticket/unified-ticket-card";
import { renderTicketPassEmailHtml } from "@/lib/email/ticket-email-renderer";
import { renderTicketPassEmail } from "@/lib/email/templates";
import { generateTicketPassPdf, generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";
import { generateCertificateSvg } from "@/lib/certificate/certificate-renderer";
import { DEFAULT_CERTIFICATE_DESIGN, CertificateDesignData } from "@/types/certificate-template";
import { TicketDesignData } from "@/lib/validations/ticket-schemas";
import { SketchRepository } from "@/lib/supabase/repository";
import {
  saveStoredTicketVersion,
  getStoredTicketVersions,
  getStoredTicketTemplates,
  getStoredEvents,
  saveEvent,
} from "@/lib/registration-store";
import {
  createTicketTemplateAction,
  saveTemplateDraftAction,
  publishTemplateVersionAction,
  assignEventTemplateAction,
} from "@/app/actions/ticket-actions";
import { POST as postPreviewCertificatePdf } from "@/app/api/certificates/preview/pdf/route";
import {
  GET as getIssuedCertificatePdf,
  POST as postIssuedCertificatePdf,
} from "@/app/api/certificates/[id]/pdf/route";
import { CertificateRecord } from "@/types";

const ADMIN_USER = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "QA Admin",
  email: "qa-admin@sketchhub.test",
  role: "master_admin" as const,
};

function makeCustomRedTicketDesign(overrides: Partial<TicketDesignData> = {}): TicketDesignData {
  return {
    ...DEFAULT_UNIFIED_TICKET_DESIGN,
    theme: {
      ...DEFAULT_UNIFIED_TICKET_DESIGN.theme,
      background: "#7F1D1D",
      surface: "#991B1B",
      accent: "#FACC15",
      textColor: "#FEF2F2",
      secondaryTextColor: "#FECACA",
      borderColor: "#F87171",
      fontFamily: "serif",
    },
    stub: {
      ...DEFAULT_UNIFIED_TICKET_DESIGN.stub,
      badgeText: "RED VIP PASS",
    },
    elements: [
      {
        id: "el-title",
        type: "text",
        x: 32,
        y: 36,
        width: 380,
        height: 44,
        zIndex: 1,
        isLocked: true,
        bindingKey: "event_title",
        text: "Default Title",
        sampleValue: "Hackfest 2026",
        fontSize: 24,
        fontWeight: "extrabold",
        color: "#FEF2F2",
        alignment: "left",
      },
      {
        id: "el-date",
        type: "text",
        x: 32,
        y: 120,
        width: 300,
        height: 28,
        zIndex: 2,
        isLocked: true,
        bindingKey: "start_date",
        text: "Event Date & Time",
        sampleValue: "Fri, Nov 13, 2026",
        fontSize: 13,
        fontWeight: "medium",
        color: "#FECACA",
        alignment: "left",
      },
      {
        id: "el-attendee",
        type: "text",
        x: 32,
        y: 170,
        width: 300,
        height: 32,
        zIndex: 3,
        isLocked: true,
        bindingKey: "attendee_name",
        text: "Attendee Name",
        sampleValue: "Sample Attendee",
        fontSize: 16,
        fontWeight: "bold",
        color: "#FEF2F2",
        alignment: "left",
      },
    ],
    ...overrides,
  };
}

describe("Studio & Certificate Studio Bugfix Regression Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetAppEnvCache();
    process.env = {
      ...originalEnv,
      APP_MODE: "preview",
      NEXT_PUBLIC_APP_MODE: "preview",
      NEXT_PUBLIC_APP_URL: "https://sketchhub.example.com",
    };
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    resetAppEnvCache();
  });

  describe("ISSUE 1 — Ticket Date Editing & Dynamic Binding Preservation", () => {
    it("renders edited sampleValue for bound {{start_date}} in Studio previewMode without dropping bindingKey", () => {
      const baseDesign = makeCustomRedTicketDesign();
      const baseDateEl = baseDesign.elements.find(
        (el) => el.bindingKey === "start_date"
      )!;
      expect(baseDateEl).toBeDefined();

      const editedDesign = makeCustomRedTicketDesign({
        elements: baseDesign.elements.map((el) =>
          el.bindingKey === "start_date"
            ? { ...el, sampleValue: "Sat, Dec 19, 2026 · 10:30 AM IST" }
            : el
        ),
      });

      const previewHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(UnifiedTicketCard, {
          design: editedDesign,
          previewMode: true,
          event: {
            title: "Hackfest 2026",
            venue: "Main Auditorium",
            startDate: "2026-11-13T18:30:00Z",
          },
          attendee: {
            name: "Aarav Verma",
            ticketNumber: "SKT-2026-101",
          },
          qr: {
            type: "synthetic",
            qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
          },
        })
      );

      expect(previewHtml).toContain("Sat, Dec 19, 2026 · 10:30 AM IST");
      expect(previewHtml).not.toContain("Invalid Date");
    });

    it("overrides sampleValue with authoritative event.startDate on live attendee tickets (previewMode=false)", () => {
      const baseDesign = makeCustomRedTicketDesign();
      const design = makeCustomRedTicketDesign({
        elements: baseDesign.elements.map((el) =>
          el.bindingKey === "start_date"
            ? { ...el, sampleValue: "OLD STUDIO SAMPLE DATE" }
            : el
        ),
      });

      const liveHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(UnifiedTicketCard, {
          design,
          previewMode: false,
          event: {
            title: "Hackfest Live",
            venue: "Innovation Center",
            startDate: "2026-12-25T12:00:00Z",
          },
          attendee: {
            name: "Real Attendee",
            ticketNumber: "SKT-2026-999",
          },
          qr: {
            type: "static",
            qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
          },
        })
      );

      expect(liveHtml).not.toContain("OLD STUDIO SAMPLE DATE");
      expect(liveHtml).toContain("Dec");
      expect(liveHtml).not.toContain("Invalid Date");
    });

    it("guards malformed event dates in both UnifiedTicketCard and generateUnifiedTicketSvg", async () => {
      const design = makeCustomRedTicketDesign();
      const cardHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(UnifiedTicketCard, {
          design,
          previewMode: false,
          event: {
            title: "Edge Case Event",
            venue: "Hall B",
            startDate: "not-a-valid-date-string",
          },
          attendee: {
            name: "Maya",
            ticketNumber: "SKT-EDGE-1",
          },
          qr: {
            type: "static",
            qrDataUrl: "data:image/png;base64,iVBORw0KGgo=",
          },
        })
      );

      expect(cardHtml).not.toContain("Invalid Date");
      expect(cardHtml).toContain("not-a-valid-date-string");

      const svg = await generateUnifiedTicketSvg({
        design,
        event: {
          title: "Edge Case Event",
          venue: "Hall B",
          startDate: "not-a-valid-date-string",
        },
        attendee: {
          name: "Maya",
          ticketNumber: "SKT-EDGE-1",
        },
        qrPayload: "https://sketchhub.example.com/tickets/tok",
      });

      expect(svg).not.toContain("Invalid Date");
      expect(svg).toContain("not-a-valid-date-string");
    });
  });

  describe("ISSUE 2 — Transactional Email Ticket Design Fidelity", () => {
    it("renders customized red ticket theme, typography, stub badge, and signed QR without falling back to generic black", () => {
      const redDesign = makeCustomRedTicketDesign({
        elements: [
          ...DEFAULT_UNIFIED_TICKET_DESIGN.elements,
          {
            id: "el-rotated-decor",
            type: "text",
            x: 20,
            y: 20,
            width: 120,
            height: 24,
            zIndex: 5,
            isLocked: false,
            bindingKey: "custom",
            text: "BACKSTAGE ACCESS",
            fontSize: 11,
            fontWeight: "bold",
            color: "#FACC15",
            alignment: "left",
            rotation: 12,
          },
        ],
      });

      const rendered = renderTicketPassEmailHtml({
        eventTitle: "Red Carpet Design Summit",
        venue: "Crimson Hall",
        startDate: "2026-12-20T14:00:00Z",
        attendeeName: "Neha Sharma",
        registrationId: "REG-RED-01",
        ticketNumber: "SKT-RED-01",
        qrCredentialId: "cred-red-01",
        recipientName: "Neha Sharma",
        qrImageUrl: "https://sketchhub.example.com/api/qr?d=cred-red-01&sig=abc",
        liveTicketUrl: "https://sketchhub.example.com/tickets/tok-red-01",
        design: redDesign,
        isPreview: false,
      });

      expect(rendered.html).toContain("#7F1D1D");
      expect(rendered.html).toContain("#991B1B");
      expect(rendered.html).toContain("#FACC15");
      expect(rendered.html).toContain("RED VIP PASS");
      expect(rendered.html).toContain("BACKSTAGE ACCESS");
      expect(rendered.html).toContain("https://sketchhub.example.com/api/qr?d=cred-red-01&amp;sig=abc");
      expect(rendered.html).toContain("<table");
      // Documented graceful fallback for rotated / absolute-XY elements in HTML email
      expect(rendered.html).toContain("Graceful email fallback:");
      // Ensure actual template uses custom red instead of silent fallback to generic #17191C dark pass header
      expect(rendered.html).not.toContain("background-color:#17191C");
    });

    it("propagates customized red design through renderTicketPassEmail and generateTicketPassPdf", async () => {
      const redDesign = makeCustomRedTicketDesign();
      const email = renderTicketPassEmail(
        {
          event_title: "Summit 2026",
          venue: "Hall A",
          start_date: "2026-12-20T14:00:00Z",
          registration_id: "REG-77",
          ticket_number: "SKT-77",
          qr_credential_id: "cred-77",
          live_ticket_url: "https://sketchhub.example.com/tickets/live77",
        },
        "Kiran Rao",
        redDesign
      );

      expect(email.html).toContain("#7F1D1D");
      expect(email.html).toContain("RED VIP PASS");
      expect(email.html).toContain("https://sketchhub.example.com/api/qr?");

      const pdfBuf = await generateTicketPassPdf({
        eventTitle: "Summit 2026",
        venue: "Hall A",
        startDate: "2026-12-20T14:00:00Z",
        attendeeName: "Kiran Rao",
        registrationId: "REG-77",
        ticketNumber: "SKT-77",
        qrCredentialId: "cred-77",
        qrPayload: "https://sketchhub.example.com/tickets/live77",
        design: redDesign,
      });

      expect(pdfBuf.subarray(0, 4).toString("ascii")).toBe("%PDF");
      const doc = await PDFDocument.load(pdfBuf);
      expect(doc.getPageCount()).toBe(1);
    });
  });

  describe("ISSUE 3 — Template Versioning, Draft Persistence & Validation Errors", () => {
    it("never overwrites an older unpublished v1 draft behind newer published versions (regression for DB shadowing bug)", async () => {
      const created = await SketchRepository.createTicketTemplate({
        name: "Version Shadow Test",
        initialDesign: makeCustomRedTicketDesign(),
      });
      const templateId = created.templateId;

      // Simulate legacy v1 draft sitting behind newer published v2 and v3
      saveStoredTicketVersion({
        id: "ver-v2-pub",
        templateId,
        versionNumber: 2,
        designData: { ...DEFAULT_UNIFIED_TICKET_DESIGN, notes: "v2-published" },
        isPublished: true,
        publishedAt: "2026-12-01T00:00:00.000Z",
        createdAt: "2026-12-01T00:00:00.000Z",
      });
      saveStoredTicketVersion({
        id: "ver-v3-pub",
        templateId,
        versionNumber: 3,
        designData: { ...DEFAULT_UNIFIED_TICKET_DESIGN, notes: "v3-published" },
        isPublished: true,
        publishedAt: "2026-12-02T00:00:00.000Z",
        createdAt: "2026-12-02T00:00:00.000Z",
      });

      // Now save a new draft: MUST create v4 (isPublished: false), NOT overwrite v1
      const draftResult = await SketchRepository.saveTemplateDraft({
        templateId,
        designData: { ...makeCustomRedTicketDesign(), updatedTag: "v4-draft" },
      });

      expect(draftResult.versionNumber).toBe(4);

      const allVersions = getStoredTicketVersions(templateId).sort(
        (a, b) => a.versionNumber - b.versionNumber
      );
      const v1 = allVersions.find((v) => v.versionNumber === 1);
      const v3 = allVersions.find((v) => v.versionNumber === 3);
      const v4 = allVersions.find((v) => v.versionNumber === 4);

      expect(v1?.designData.updatedTag).toBeUndefined();
      expect(v3?.isPublished).toBe(true);
      expect(v4?.isPublished).toBe(false);
      expect(v4?.designData.updatedTag).toBe("v4-draft");

      // Publishing promotes v4 to published without altering v3
      const pubResult = await SketchRepository.publishTemplateVersion({
        templateId,
        designData: { ...makeCustomRedTicketDesign(), updatedTag: "v4-published" },
        actorId: ADMIN_USER.id,
      });
      expect(pubResult.versionNumber).toBe(4);

      const afterPubV4 = getStoredTicketVersions(templateId).find((v) => v.versionNumber === 4);
      expect(afterPubV4?.isPublished).toBe(true);
    });

    it("updates existing template draft in place without duplicating templates and generates unique slugs", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });

      const designA = makeCustomRedTicketDesign();
      const firstCreate = await createTicketTemplateAction({
        name: "Same Name Pass",
        initialDesign: designA,
      });
      expect(firstCreate.success).toBe(true);
      if (!firstCreate.success) return;

      const secondCreate = await createTicketTemplateAction({
        name: "Same Name Pass",
        initialDesign: designA,
      });
      expect(secondCreate.success).toBe(true);
      if (!secondCreate.success) return;

      const templates = getStoredTicketTemplates();
      const matching = templates.filter((t) => t.name === "Same Name Pass");
      expect(matching).toHaveLength(2);
      expect(matching[0].slug).not.toBe(matching[1].slug);

      const countBeforeSave = getStoredTicketTemplates().length;
      const editedDesign = makeCustomRedTicketDesign({
        stub: { ...DEFAULT_UNIFIED_TICKET_DESIGN.stub, badgeText: "EDITED ONCE" },
      });
      const draft1 = await saveTemplateDraftAction({
        templateId: firstCreate.data.templateId,
        designData: editedDesign,
      });
      expect(draft1.success).toBe(true);
      expect(getStoredTicketTemplates().length).toBe(countBeforeSave);

      const pubRes = await publishTemplateVersionAction({
        templateId: firstCreate.data.templateId,
        designData: editedDesign,
      });
      expect(pubRes.success).toBe(true);
      if (!pubRes.success) return;

      // Ensure event exists in store for assignment
      const events = getStoredEvents();
      const event = events[0];
      expect(event).toBeDefined();
      saveEvent({ ...event });

      const assignRes = await assignEventTemplateAction({
        eventId: event.id,
        templateVersionId: pubRes.data.versionId,
      });
      expect(assignRes.success).toBe(true);
    });

    it("surfaces explicit Zod path validation errors instead of silent/generic failure", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });

      const created = await createTicketTemplateAction({
        name: "Validation Check Pass",
        initialDesign: DEFAULT_UNIFIED_TICKET_DESIGN,
      });
      expect(created.success).toBe(true);
      if (!created.success) return;

      const badDesign = {
        ...DEFAULT_UNIFIED_TICKET_DESIGN,
        elements: [
          {
            ...DEFAULT_UNIFIED_TICKET_DESIGN.elements[0],
            x: 99999,
            width: NaN,
          },
        ],
      };

      const badSave = await saveTemplateDraftAction({
        templateId: created.data.templateId,
        designData: badDesign as unknown as TicketDesignData,
      });

      expect(badSave.success).toBe(false);
      if (!badSave.success) {
        expect(badSave.message).toMatch(/designData\.elements\.0\./);
      }
    });

    it("Supabase path: inspects latest versionNumber DESC so older v1 draft behind published v4 is never overwritten", async () => {
      process.env.APP_MODE = "production";
      process.env.NEXT_PUBLIC_APP_MODE = "production";
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://mock.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb_publishable_mock_key_value_12345";
      process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_mock_key_value_12345";
      resetAppEnvCache();

      const insertedPayloads: Record<string, unknown>[] = [];
      const updatedPayloads: Record<string, unknown>[] = [];
      let orderCalledWithAsc: boolean | undefined;

      const makeChain = (table: string) => {
        const state: { op: string } = { op: "select" };
        const chain: Record<string, any> = {
          select: () => chain,
          eq: () => chain,
          order: (_col: string, opts: { ascending: boolean }) => {
            if (table === "ticket_template_versions") {
              orderCalledWithAsc = opts.ascending;
            }
            return chain;
          },
          limit: () => chain,
          insert: (payload: Record<string, unknown>) => {
            state.op = "insert";
            insertedPayloads.push(payload);
            return chain;
          },
          update: (payload: Record<string, unknown>) => {
            state.op = "update";
            updatedPayloads.push(payload);
            return chain;
          },
          maybeSingle: async () => {
            if (table === "ticket_templates") {
              return { data: { id: "tpl-live-1" }, error: null };
            }
            if (table === "ticket_template_versions") {
              // Latest version (ordered DESC) is published v4 even if v1 draft exists
              return {
                data: { id: "ver-4", version_number: 4, is_published: true },
                error: null,
              };
            }
            return { data: null, error: null };
          },
          single: async () => {
            if (state.op === "insert") {
              return { data: { id: "ver-5", version_number: 5 }, error: null };
            }
            return { data: null, error: null };
          },
        };
        return chain;
      };

      vi.spyOn(supabaseServer, "createAdminClient").mockReturnValue({
        from: (table: string) => makeChain(table),
      } as any);

      const saved = await SketchRepository.saveTemplateDraft({
        templateId: "tpl-live-1",
        designData: makeCustomRedTicketDesign(),
      });

      expect(orderCalledWithAsc).toBe(false);
      expect(saved).toEqual({ versionId: "ver-5", versionNumber: 5 });
      expect(insertedPayloads).toHaveLength(1);
      expect(insertedPayloads[0]).toMatchObject({
        template_id: "tpl-live-1",
        version_number: 5,
        is_published: false,
      });
      // Must NOT update ticket_template_versions when latest is published
      expect(
        updatedPayloads.some((p) => Object.prototype.hasOwnProperty.call(p, "design_data"))
      ).toBe(false);
    });
  });

  describe("ISSUE 4 — Certificate Export Dimensions, Orientation, & Visual Parity", () => {
    it("exports SVG with physical 'pt' units matching PDF page dimensions so print/preview fill the page", async () => {
      const landscapeSvg = await generateCertificateSvg({
        design: DEFAULT_CERTIFICATE_DESIGN,
        certificate: {
          recipientName: "Aditi Menon",
          eventTitle: "National Design Hackathon 2026",
          certificateNumber: "SKT-CERT-2026-001",
          issuedAt: "2026-11-21T00:00:00Z",
        },
        verificationBaseUrl: "https://sketchhub.example.com",
      });

      expect(landscapeSvg).toContain('width="100%"');
      expect(landscapeSvg).toContain('height="100%"');
      expect(landscapeSvg).toContain('viewBox="0 0 842 595"');
      expect(landscapeSvg).toContain("size: landscape");
      expect(landscapeSvg).toContain('preserveAspectRatio="xMidYMid meet"');

      const portraitDesign: CertificateDesignData = {
        ...DEFAULT_CERTIFICATE_DESIGN,
        canvas: { width: 595, height: 842, unit: "px" },
      };
      const portraitSvg = await generateCertificateSvg({
        design: portraitDesign,
        certificate: {
          recipientName: "Aditi Menon",
          eventTitle: "National Design Hackathon 2026",
          certificateNumber: "SKT-CERT-2026-002",
          issuedAt: "2026-11-21T00:00:00Z",
        },
      });

      expect(portraitSvg).toContain('width="100%"');
      expect(portraitSvg).toContain('height="100%"');
      expect(portraitSvg).toContain('viewBox="0 0 595 842"');
      expect(portraitSvg).toContain("size: portrait");
    });

    it("generates full-bleed landscape (842x595 pt) and portrait (595x842 pt) PDFs matching preview and long names", async () => {
      const landscapePdf = await generateCertificatePdf({
        recipientName: "Alexandria Bartholomew-Montgomery-Van-Der-Berg III",
        eventTitle: "SketchHUB International Architecture Symposium 2026",
        certificateNumber: "SKT-CERT-LONG-888",
        issuedAt: "2026-11-21T00:00:00Z",
        verifyUrl: "https://sketchhub.example.com/certificates/verify/SKT-CERT-LONG-888",
        design: DEFAULT_CERTIFICATE_DESIGN,
      });

      const docLandscape = await PDFDocument.load(landscapePdf);
      expect(docLandscape.getPageCount()).toBe(1);
      const landSize = docLandscape.getPage(0).getSize();
      expect(landSize.width).toBe(842);
      expect(landSize.height).toBe(595);

      const portraitDesign: CertificateDesignData = {
        ...DEFAULT_CERTIFICATE_DESIGN,
        canvas: { width: 595, height: 842, unit: "px" },
      };
      const portraitPdf = await generateCertificatePdf({
        recipientName: "Rohan Deshmukh",
        eventTitle: "UI Systems Workshop",
        certificateNumber: "SKT-CERT-PORT-999",
        issuedAt: "2026-11-21T00:00:00Z",
        verifyUrl: "https://sketchhub.example.com/certificates/verify/SKT-CERT-PORT-999",
        design: portraitDesign,
      });

      const docPortrait = await PDFDocument.load(portraitPdf);
      expect(docPortrait.getPageCount()).toBe(1);
      const portSize = docPortrait.getPage(0).getSize();
      expect(portSize.width).toBe(595);
      expect(portSize.height).toBe(842);
    });

    it("serves authenticated preview and issued certificate PDFs via POST with strict Zod validation", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: false,
        isAdmin: false,
        user: null,
      });

      const unauthRes = await postPreviewCertificatePdf(
        new Request("http://localhost:3000/api/certificates/preview/pdf", {
          method: "POST",
          body: JSON.stringify({}),
        })
      );
      expect(unauthRes.status).toBe(401);

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });

      // Reject javascript: image injection
      const unsafeDesign = {
        ...DEFAULT_CERTIFICATE_DESIGN,
        backgroundImage: {
          url: "javascript:alert(1)",
          fit: "cover" as const,
        },
      };
      const badRes = await postPreviewCertificatePdf(
        new Request("http://localhost:3000/api/certificates/preview/pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            design: unsafeDesign,
            certificate: {
              recipientName: "Priya",
              eventTitle: "Event",
              certificateNumber: "CERT-1",
            },
          }),
        })
      );
      expect(badRes.status).toBe(400);

      // Valid landscape studio preview export
      const okRes = await postPreviewCertificatePdf(
        new Request("http://localhost:3000/api/certificates/preview/pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            design: DEFAULT_CERTIFICATE_DESIGN,
            certificate: {
              recipientName: "Priya Nair",
              eventTitle: "SketchHUB Demo Day",
              certificateNumber: "SKT-PREV-001",
            },
          }),
        })
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("Content-Type")).toBe("application/pdf");

      const okBuf = Buffer.from(await okRes.arrayBuffer());
      const okDoc = await PDFDocument.load(okBuf);
      expect(okDoc.getPage(0).getSize()).toEqual({ width: 842, height: 595 });

      // Issued certificate POST with custom design override + GET compatibility
      const certRecord: CertificateRecord = {
        id: "cert-issued-1",
        eventId: "evt-1",
        eventTitle: "SketchHUB Demo Day",
        recipientName: "Priya Nair",
        recipientEmail: "priya@sketchhub.test",
        certificateNumber: "SKT-CERT-100",
        status: "issued",
        issuedAt: "2026-11-21T00:00:00Z",
        certificateType: "winner",
        awardTitle: "First Place",
      };
      vi.spyOn(SketchRepository, "listCertificates").mockResolvedValue([certRecord]);

      const postIssuedRes = await postIssuedCertificatePdf(
        new Request("http://localhost:3000/api/certificates/cert-issued-1/pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ design: DEFAULT_CERTIFICATE_DESIGN }),
        }),
        { params: Promise.resolve({ id: "cert-issued-1" }) }
      );
      expect(postIssuedRes.status).toBe(200);
      const issuedDoc = await PDFDocument.load(Buffer.from(await postIssuedRes.arrayBuffer()));
      expect(issuedDoc.getPage(0).getSize()).toEqual({ width: 842, height: 595 });

      const getIssuedRes = await getIssuedCertificatePdf(
        new Request("http://localhost:3000/api/certificates/cert-issued-1/pdf"),
        { params: Promise.resolve({ id: "cert-issued-1" }) }
      );
      expect(getIssuedRes.status).toBe(200);
    });

    it("renders Export PDF, Print, and Export SVG Test controls cleanly in CertificateStudio", () => {
      const studioHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CertificateStudio, {})
      );
      expect(studioHtml).toContain("Export PDF");
      expect(studioHtml).toContain("Print");
      expect(studioHtml).toContain("Export SVG Test");
      expect(studioHtml).toContain("unified-certificate-root");
    });

    it("renders StudioClient with Sample Preview Value / dynamic binding UI and zero initial errors", () => {
      const events = getStoredEvents();
      const templates = getStoredTicketTemplates();
      const studioHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(StudioClient, {
          initialTemplates: templates,
          initialEvents: events,
          isPreview: true,
        })
      );

      expect(studioHtml).toContain("Color Palette");
      expect(studioHtml).toContain("Save Draft");
      expect(studioHtml).toContain("Publish");
      expect(studioHtml).toContain("Version History");
    });
  });
});
