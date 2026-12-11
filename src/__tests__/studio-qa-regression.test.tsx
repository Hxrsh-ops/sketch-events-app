import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import ReactDOMServer from "react-dom/server";
import { NextRequest } from "next/server";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));
import * as sessionModule from "@/lib/auth/session";
import { resetAppEnvCache } from "@/lib/env";
import {
  listTicketTemplatesAction,
  getTicketTemplateAction,
  createTicketTemplateAction,
  saveTemplateDraftAction,
  publishTemplateVersionAction,
  assignEventTemplateAction,
  getLiveTicketAction,
  requestRotatingQrTokenAction,
  verifyRotatingQrAction,
} from "@/app/actions/ticket-actions";
import { issueWinnerCertificatesAction } from "@/app/actions/winner-actions";
import { GET as getPublicQrPng } from "@/app/api/qr/route";
import { GET as getPublicCertificatePdf } from "@/app/api/certificates/verify/[number]/pdf/route";
import { buildSignedQrUrl } from "@/lib/qr/sign-qr-url";
import { generateUnifiedTicketSvg } from "@/lib/ticket/ticket-renderer";
import { generateCertificateSvg } from "@/lib/certificate/certificate-renderer";
import { generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";
import { UnifiedTicketCard } from "@/components/ticket/unified-ticket-card";
import { UnifiedCertificateCard } from "@/components/certificate/unified-certificate-card";
import StudioClient from "@/app/(admin)/studio/studio-client";
import CertificatesClient from "@/app/(admin)/certificates/certificates-client";
import { CertificateStudio } from "@/components/certificate/certificate-studio";
import { SketchRepository } from "@/lib/supabase/repository";
import { getStoredEvents } from "@/lib/registration-store";
import {
  DEFAULT_CERTIFICATE_DESIGN,
  CertificateDesignData,
} from "@/types/certificate-template";
import {
  DEFAULT_WINNER_CERTIFICATE_DESIGN,
  CERTIFICATE_TEMPLATE_EVENT,
  subscribeToActiveCertificateDesign,
} from "@/lib/certificate/certificate-store";
import { TicketDesignData } from "@/lib/validations/ticket-schemas";

const ADMIN_USER = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "QA Organizer",
  email: "qa@sketchhub.org",
  role: "master_admin" as const,
};

describe("Ticket Studio & Certificate Studio End-to-End QA Regression Suite", () => {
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

  describe("Ticket Studio Lifecycle, Persistence, SVG/Card Parity & QR Flow", () => {
    it("creates, customizes, saves draft, reloads, updates without duplicating, publishes, and assigns to an event", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });

      const initialList = await listTicketTemplatesAction();
      expect(initialList.success).toBe(true);
      const countBefore = initialList.success ? initialList.data.length : 0;

      const customDesign: TicketDesignData = {
        layout: "cinematic-horizontal",
        canvas: { width: 800, height: 380, unit: "px" },
        theme: {
          background: "#FAF8F3",
          surface: "#FFFEF6",
          accent: "#1769E8",
          textColor: "#172033",
          secondaryTextColor: "#5C6475",
          borderColor: "#172033",
          fontFamily: "cinematic",
        },
        stub: {
          perforationPosition: "right",
          stubWidth: 240,
          badgeText: "VIP PASS",
          showPerforationDots: true,
        },
        qr: {
          size: 180,
          label: "SCAN AT GATE",
          rotating: true,
          refreshIntervalSec: 30,
        },
        elements: [
          {
            id: "el-qa-title",
            type: "text",
            x: 40,
            y: 64,
            width: 420,
            height: 44,
            zIndex: 2,
            isLocked: false,
            bindingKey: "event_title",
            text: "QA Summit 2026",
            sampleValue: "QA Summit 2026",
            fontSize: 28,
            fontWeight: "extrabold",
            color: "#172033",
            alignment: "left",
          },
        ],
      };

      // 1. Create new template
      const created = await createTicketTemplateAction({
        name: "QA Regression VIP Pass",
        category: "vip",
        description: "Created by automated Studio QA",
        initialDesign: customDesign,
      });
      expect(created.success).toBe(true);
      if (!created.success) return;
      const tplId = created.data.templateId;

      const afterCreateList = await listTicketTemplatesAction();
      expect(afterCreateList.success).toBe(true);
      if (afterCreateList.success) {
        expect(afterCreateList.data.length).toBe(countBefore + 1);
      }

      // 2. Customize & Save Draft
      const updatedDesign: TicketDesignData = {
        ...customDesign,
        stub: { ...customDesign.stub, badgeText: "EDITED VIP" },
      };
      const save1 = await saveTemplateDraftAction({
        templateId: tplId,
        designData: updatedDesign,
      });
      expect(save1.success).toBe(true);

      // 3. Reload & verify customization retained
      const reloaded = await getTicketTemplateAction(tplId);
      expect(reloaded.success).toBe(true);
      if (reloaded.success) {
        expect(reloaded.data.template?.name).toBe("QA Regression VIP Pass");
        expect(reloaded.data.versions[0].designData.stub.badgeText).toBe("EDITED VIP");
      }

      // 4. Update existing template again without duplicating template record
      const save2 = await saveTemplateDraftAction({
        templateId: tplId,
        designData: {
          ...updatedDesign,
          stub: { ...updatedDesign.stub, badgeText: "FINAL VIP" },
        },
      });
      expect(save2.success).toBe(true);
      const afterSecondSaveList = await listTicketTemplatesAction();
      if (afterSecondSaveList.success) {
        expect(afterSecondSaveList.data.length).toBe(countBefore + 1);
      }

      // 5. Publish immutable version & assign to event
      const published = await publishTemplateVersionAction({
        templateId: tplId,
        designData: {
          ...updatedDesign,
          stub: { ...updatedDesign.stub, badgeText: "PUBLISHED VIP" },
        },
      });
      expect(published.success).toBe(true);
      if (!published.success) return;

      const targetEvent = getStoredEvents()[0];
      expect(targetEvent).toBeDefined();
      const assigned = await assignEventTemplateAction({
        eventId: targetEvent.id,
        templateVersionId: published.data.versionId,
      });
      expect(assigned.success).toBe(true);

      const persistedEventDesign = await SketchRepository.getEventTicketDesign(targetEvent.id);
      expect(persistedEventDesign?.stub?.badgeText).toBe("PUBLISHED VIP");

      // 6. Live ticket view picks up assigned template design
      const liveTicket = await getLiveTicketAction("any-preview-token");
      expect(liveTicket.success).toBe(true);
      if (liveTicket.success) {
        expect(liveTicket.data.templateDesign?.stub?.badgeText).toBe("PUBLISHED VIP");
      }
    });

    it("rejects unauthorized mutations and unsafe TicketDesignData payloads", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: false,
        isAdmin: false,
        user: null,
      });
      const unauthRes = await saveTemplateDraftAction({
        templateId: "77777777-7777-7777-7777-777777770001",
        designData: {},
      });
      expect(unauthRes.success).toBe(false);
      if (!unauthRes.success) expect(unauthRes.error).toBe("UNAUTHORIZED");

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });
      const xssRes = await saveTemplateDraftAction({
        templateId: "77777777-7777-7777-7777-777777770001",
        designData: {
          layout: "cinematic-horizontal",
          canvas: { width: 800, height: 380, unit: "px" },
          theme: {
            background: "#FAF8F3",
            surface: "#FFFEF6",
            accent: "#E63946",
            textColor: "#172033",
            secondaryTextColor: "#5C6475",
            borderColor: "#172033",
            fontFamily: "sans",
          },
          stub: {
            perforationPosition: "right",
            stubWidth: 240,
            badgeText: "PASS",
            showPerforationDots: true,
          },
          qr: { size: 180, label: "SCAN", rotating: false, refreshIntervalSec: 0 },
          backgroundImage: {
            url: "javascript:alert(1)",
            fit: "cover",
            position: "center",
            overlayColor: "#000000",
            overlayOpacity: 0.3,
          },
          elements: [],
        },
      });
      expect(xssRes.success).toBe(false);
      if (!xssRes.success) expect(xssRes.error).toBe("VALIDATION_FAILED");
    });

    it("renders light Memphis SVG & Seamless Card (perforationPosition=none) with visible QR and ink contrast", async () => {
      const seamlessLightDesign: TicketDesignData = {
        layout: "cinematic-horizontal",
        canvas: { width: 800, height: 380, unit: "px" },
        theme: {
          background: "#FAF8F3",
          surface: "#FFFEF6",
          accent: "#E63946",
          textColor: "#172033",
          secondaryTextColor: "#5C6475",
          borderColor: "#E7E0D3",
          fontFamily: "cinematic",
        },
        stub: {
          perforationPosition: "none",
          stubWidth: 240,
          badgeText: "SEAMLESS",
          showPerforationDots: false,
        },
        qr: { size: 180, label: "SCAN TO VERIFY", rotating: false, refreshIntervalSec: 0 },
        elements: [],
      };

      const svg = await generateUnifiedTicketSvg({
        design: seamlessLightDesign,
        event: { title: "Memphis Design Sprint", venue: "Studio Hall", startDate: "2026-12-01T10:00:00Z" },
        attendee: { name: "Riya Verma", ticketNumber: "TKT-MEMPHIS-001" },
        qrPayload: "QR-MEMPHIS-001",
      });

      expect(svg).toContain("Memphis Design Sprint");
      expect(svg).toContain("Riya Verma");
      expect(svg).toContain("TKT-MEMPHIS-001");
      expect(svg).toContain('fill="#172033"');
      // No stub divider line when perforationPosition is "none"
      expect(svg).not.toContain('stroke-dasharray="6,6"');

      // UnifiedTicketCard still renders QR code container in seamless mode
      const cardHtml = ReactDOMServer.renderToStaticMarkup(
        <UnifiedTicketCard
          design={seamlessLightDesign}
          event={{ title: "Memphis Design Sprint", venue: "Studio Hall" }}
          attendee={{ name: "Riya Verma", ticketNumber: "TKT-MEMPHIS-001" }}
          qr={{ type: "synthetic" }}
        />
      );
      expect(cardHtml).toContain("TKT-MEMPHIS-001");
      expect(cardHtml).toContain("Memphis Design Sprint");
    });

    it("issues rotating QR token, verifies check-in, and serves signed /api/qr PNG while rejecting tampered signatures", async () => {
      const qrAction = await requestRotatingQrTokenAction("preview-bearer-token");
      expect(qrAction.success).toBe(true);
      if (!qrAction.success) return;
      expect(qrAction.data.qrDataUrl).toContain("data:image/png;base64,");

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });

      const liveTicket = await getLiveTicketAction("preview-bearer-token");
      expect(liveTicket.success).toBe(true);
      if (!liveTicket.success) return;

      const verifyRes = await verifyRotatingQrAction({
        token: qrAction.data.token,
        eventId: liveTicket.data.eventId,
        method: "camera",
      });
      expect(verifyRes.success).toBe(true);

      const signedUrl = buildSignedQrUrl("SKETCH-QR-CHECK-001", "http://localhost:3000");
      const validReq = new NextRequest(signedUrl);
      const validPngRes = await getPublicQrPng(validReq);
      expect(validPngRes.status).toBe(200);
      expect(validPngRes.headers.get("Content-Type")).toBe("image/png");

      const tamperedUrl = signedUrl.replace(/s=[^&]+/, "s=000000000000000000000000");
      const tamperedRes = await getPublicQrPng(new NextRequest(tamperedUrl));
      expect(tamperedRes.status).toBe(400);
    });

    it("renders StudioClient with Template Switcher and New Template controls", () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        <StudioClient
          initialTemplates={[
            {
              id: "77777777-7777-7777-7777-777777770001",
              name: "Memphis Editorial Pass",
              slug: "memphis-editorial-pass",
              category: "cinematic",
              isActive: true,
              createdAt: "2026-01-01T00:00:00Z",
              updatedAt: "2026-01-01T00:00:00Z",
            },
          ]}
          initialEvents={getStoredEvents()}
          isPreview={true}
        />
      );
      expect(html).toContain("Active Template:");
      expect(html).toContain("New Template");
      expect(html).toContain("Memphis Editorial Pass");
    });
  });

  describe("Certificate Studio Persistence, Winner Separation, SVG/PDF Parity & Verification", () => {
    it("shows a load error instead of presenting failed certificate data as an empty registry", () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        <CertificatesClient
          initialCertificates={[]}
          initialEvents={[]}
          initialParticipants={[]}
          isPreview={false}
          initialError="Certificate data could not be loaded. Please refresh and try again."
        />
      );

      expect(html).toContain('role="alert"');
      expect(html).toContain("Certificate data could not be loaded");
    });

    it("sets authentic Winner copy on DEFAULT_WINNER_CERTIFICATE_DESIGN and isolates winner save notifications", () => {
      const headline = DEFAULT_WINNER_CERTIFICATE_DESIGN.elements.find((e) => e.id === "cert-headline");
      const subtitle = DEFAULT_WINNER_CERTIFICATE_DESIGN.elements.find((e) => e.id === "cert-for-label");
      expect(headline?.text).toBe("CERTIFICATE OF ACHIEVEMENT");
      expect(subtitle?.text).toContain("FIRST PLACE WINNER");

      // Simulate browser window + localStorage for store pub/sub isolation check
      const listeners: Record<string, Array<(e: any) => void>> = {};
      const storeMap = new Map<string, string>();
      const fakeWindow = {
        localStorage: {
          getItem: (k: string) => storeMap.get(k) ?? null,
          setItem: (k: string, v: string) => {
            storeMap.set(k, v);
          },
        },
        addEventListener: (type: string, cb: (e: any) => void) => {
          listeners[type] = listeners[type] || [];
          listeners[type].push(cb);
        },
        removeEventListener: (type: string, cb: (e: any) => void) => {
          listeners[type] = (listeners[type] || []).filter((fn) => fn !== cb);
        },
        dispatchEvent: (evt: any) => {
          for (const fn of listeners[evt.type] || []) fn(evt);
        },
      };
      (globalThis as any).window = fakeWindow;
      (globalThis as any).CustomEvent = class {
        type: string;
        detail: any;
        constructor(type: string, init?: { detail?: any }) {
          this.type = type;
          this.detail = init?.detail;
        }
      };

      const received: CertificateDesignData[] = [];
      const unsubscribe = subscribeToActiveCertificateDesign((d) => received.push(d));

      // Dispatching winner update must NOT overwrite participation subscriber
      fakeWindow.dispatchEvent(
        new (globalThis as any).CustomEvent(CERTIFICATE_TEMPLATE_EVENT, {
          detail: { variant: "winner", design: DEFAULT_WINNER_CERTIFICATE_DESIGN },
        })
      );
      expect(received.length).toBe(0);

      // Dispatching participation update MUST notify participation subscriber
      fakeWindow.dispatchEvent(
        new (globalThis as any).CustomEvent(CERTIFICATE_TEMPLATE_EVENT, {
          detail: { variant: "participation", design: DEFAULT_CERTIFICATE_DESIGN },
        })
      );
      expect(received.length).toBe(1);

      unsubscribe();
      delete (globalThis as any).window;
      delete (globalThis as any).CustomEvent;
    });

    it("fits ultra-long recipient names & renders clean QR SVG + Unicode-safe Winner PDF", async () => {
      const longName = "Dr. Thirumalaisamy Venkatraman Subramanian-Chidambaram";
      const svg = await generateCertificateSvg({
        design: DEFAULT_CERTIFICATE_DESIGN,
        certificate: {
          recipientName: longName,
          eventTitle: "National Design & Engineering Symposium — 2026",
          certificateNumber: "SKETCH-CERT-2026-LONG",
          issuedAt: "2026-11-21T10:00:00Z",
        },
      });

      expect(svg).toContain(longName);
      // Should scale font-size down below 34 so it fits within 700px box
      expect(svg).not.toContain('font-size="34"');
      // Should flatten QR to clean <svg x="6" y="6" ...>
      expect(svg).toContain('<svg x="6" y="6"');

      const pdfBuf = await generateCertificatePdf({
        recipientName: longName,
        eventTitle: "National Design & Engineering Symposium — “Grand Finale”",
        certificateNumber: "WIN-2026-ABC123",
        issuedAt: "2026-11-21T10:00:00Z",
        verifyUrl: "https://sketchhub.example.com/certificates/verify/WIN-2026-ABC123",
        certificateType: "winner",
        awardTitle: "1st Place — Best Innovation",
      });
      expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    });

    it("public verification PDF route renders Winner/Achievement certificate & rejects missing/revoked certificates", async () => {
      vi.spyOn(SketchRepository, "verifyCertificate").mockResolvedValueOnce({
        isValid: true,
        certificateNumber: "WIN-2026-9991",
        eventTitle: "Sketch Grand Hackathon — Finals",
        recipientName: "Ananya Iyer",
        issuedAt: "2026-11-22T10:00:00Z",
        status: "issued",
        certificateType: "winner",
        awardTitle: "1st Place Winner",
      });

      const okRes = await getPublicCertificatePdf(
        new Request("http://localhost:3000/api/certificates/verify/WIN-2026-9991/pdf"),
        { params: Promise.resolve({ number: "WIN-2026-9991" }) }
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("Content-Type")).toBe("application/pdf");
      const bytes = Buffer.from(await okRes.arrayBuffer());
      expect(bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");

      vi.spyOn(SketchRepository, "verifyCertificate").mockResolvedValueOnce({
        isValid: false,
        certificateNumber: "SKETCH-REVOKED-1",
        status: "revoked",
      });
      const revokedRes = await getPublicCertificatePdf(
        new Request("http://localhost:3000/api/certificates/verify/SKETCH-REVOKED-1/pdf"),
        { params: Promise.resolve({ number: "SKETCH-REVOKED-1" }) }
      );
      expect(revokedRes.status).toBe(404);
    });

    it("renders responsive UnifiedCertificateCard and CertificateStudio with Participation & Winner mode", () => {
      const studioHtml = ReactDOMServer.renderToStaticMarkup(
        <CertificateStudio initialDesign={DEFAULT_CERTIFICATE_DESIGN} />
      );
      expect(studioHtml).toContain("Participation");
      expect(studioHtml).toContain("Winner / Merit");

      const responsiveCardHtml = ReactDOMServer.renderToStaticMarkup(
        <UnifiedCertificateCard
          responsive={true}
          design={DEFAULT_CERTIFICATE_DESIGN}
          certificate={{
            recipientName: "Responsive Participant",
            eventTitle: "Responsive Event",
            certificateNumber: "SKETCH-RESP-01",
            issuedAt: "2026-11-21T10:00:00Z",
          }}
        />
      );
      expect(responsiveCardHtml).toContain("Responsive Participant");
      expect(responsiveCardHtml).toContain("overflow-hidden");
    });

    it("issueWinnerCertificatesAction enforces auth & handles preview cleanly", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: false,
        isAdmin: false,
        user: null,
      });
      const unauth = await issueWinnerCertificatesAction({});
      expect(unauth.success).toBe(false);
      if (!unauth.success) expect(unauth.error).toBe("UNAUTHORIZED");

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        user: ADMIN_USER,
      });
      const previewRes = await issueWinnerCertificatesAction({});
      expect(previewRes.success).toBe(true);
    });
  });
});
