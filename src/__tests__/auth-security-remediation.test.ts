import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import React from "react";
import ReactDOMServer from "react-dom/server";

const mockState = vi.hoisted(() => ({
  appEnv: {
    mode: "preview" as "preview" | "production",
    supabaseUrl: undefined as string | undefined,
    supabaseAnonKey: undefined as string | undefined,
    appUrl: "https://custom-sketch.example.com",
  },
  cookieGet: vi.fn(),
  authUser: null as any,
  sessionResult: {
    isAuthenticated: false,
    isAdmin: false,
    user: null as any,
  },
  repository: {
    isPreview: vi.fn(() => true),
    getEventCount: vi.fn(async () => 42),
    listParticipants: vi.fn(async () => []),
    listAuditLogs: vi.fn(async () => []),
    listCertificates: vi.fn(async (): Promise<any[]> => []),
    verifyCertificate: vi.fn(async () => null as any),
  },
  qrToBuffer: vi.fn(async (_url: string) => {
    // Minimal 1x1 transparent PNG
    return Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64"
    );
  }),
  useAuthValue: {
    user: null as any,
    isLoading: false,
  },
}));

vi.mock("@/lib/env", () => ({
  getAppEnv: () => mockState.appEnv,
  resetAppEnvCache: vi.fn(),
}));

vi.mock("@/lib/env.server", () => ({
  getServerEnv: () => ({
    emailProvider: "test",
    emailFrom: "noreply@sketch.test",
  }),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mockState.cookieGet,
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => null),
}));

vi.mock("@/lib/supabase/repository", () => ({
  SketchRepository: mockState.repository,
}));

vi.mock("qrcode", () => ({
  default: {
    toBuffer: mockState.qrToBuffer,
  },
}));

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => mockState.useAuthValue,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => null,
}));

import { updateSession } from "@/lib/supabase/middleware";
import { verifyAdminSession } from "@/lib/auth/session";
import { createSignedSessionToken } from "@/lib/auth/temporary-admin";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import { exportRosterDataAction } from "@/app/actions/export-actions";
import { GET as getEventsCount } from "@/app/api/events/count/route";
import { GET as getCertificatePdfById } from "@/app/api/certificates/[id]/pdf/route";
import { GET as getPublicCertificatePdf } from "@/app/api/certificates/verify/[number]/pdf/route";
import { dispatchAdminAlert, resetAdminAlertCooldowns } from "@/lib/alerts/admin-alerts";
import { ThemeProvider } from "@/components/theme/theme-provider";
import SettingsPage from "@/app/(admin)/settings/page";

describe("Auth & Security Remediation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SESSION_SECRET = "qa-test-session-signing-secret-32-chars-min";
    mockState.appEnv = {
      mode: "preview",
      supabaseUrl: undefined,
      supabaseAnonKey: undefined,
      appUrl: "https://custom-sketch.example.com",
    };
    mockState.cookieGet.mockReturnValue(undefined);
    mockState.repository.isPreview.mockReturnValue(true);
    mockState.repository.getEventCount.mockResolvedValue(42);
    resetAdminAlertCooldowns();
  });

  describe("1. Middleware dotted-path bypass & redirect sanitization", () => {
    it("blocks dotted admin/API routes from bypassing auth and sets security headers", async () => {
      for (const path of ["/admin/v1.0/users", "/settings/config.json"]) {
        const req = new NextRequest(`http://localhost:3000${path}`);
        const res = await updateSession(req);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toContain("/ops/gateway");
        expect(res.headers.get("Cache-Control")).toContain("no-store");
        expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
      }

      const apiReq = new NextRequest("http://localhost:3000/api/events/1.2");
      const apiRes = await updateSession(apiReq);
      expect(apiRes.status).toBe(401);
      expect(apiRes.headers.get("Cache-Control")).toContain("no-store");
      expect(apiRes.headers.get("X-Robots-Tag")).toContain("noindex");
    });

    it("allows explicit public asset prefixes and PWA assets without auth redirect", async () => {
      for (const path of [
        "/fonts/inter.woff2",
        "/images/events/event-cover-07.jpg",
        "/icons/icon-192.png",
        "/manifest.webmanifest",
        "/sw.js",
        "/sketch-logo.png",
      ]) {
        const req = new NextRequest(`http://localhost:3000${path}`);
        const res = await updateSession(req);
        expect(res.status).toBe(200);
        expect(res.headers.get("Cache-Control")).toBeNull();
      }
    });

    it("sanitizes open-redirect attempts via sanitizeInternalRedirect", async () => {
      const token = createSignedSessionToken({
        id: "admin-1",
        name: "Master Admin",
        email: "admin@sketch.test",
        role: "master_admin",
      });

      for (const malicious of ["//evil.com", "/\\evil.com", "https://evil.com"]) {
        const req = new NextRequest(
          `http://localhost:3000/ops/gateway?redirect=${encodeURIComponent(malicious)}`
        );
        req.cookies.set(PREVIEW_SESSION_COOKIE, token);
        const res = await updateSession(req);
        expect(res.status).toBe(307);
        expect(new URL(res.headers.get("location")!).pathname).toBe("/");
      }

      const validReq = new NextRequest(
        `http://localhost:3000/ops/gateway?redirect=${encodeURIComponent("/events")}`
      );
      validReq.cookies.set(PREVIEW_SESSION_COOKIE, token);
      const validRes = await updateSession(validReq);
      expect(validRes.status).toBe(307);
      expect(new URL(validRes.headers.get("location")!).pathname).toBe("/events");
    });
  });

  describe("2. Preview session unsigned cookie rejection", () => {
    it("rejects unsigned JSON preview cookies with INVALID_SESSION_TOKEN", async () => {
      const unsignedCookie = encodeURIComponent(
        JSON.stringify({ id: "forged-1", role: "master_admin", email: "forged@sketch.test" })
      );
      mockState.cookieGet.mockReturnValue({ value: unsignedCookie });

      const result = await verifyAdminSession();
      expect(result.isAuthenticated).toBe(false);
      expect(result.isAdmin).toBe(false);
      expect(result.user).toBeNull();
      expect(result.error).toBe("INVALID_SESSION_TOKEN");
    });

    it("accepts cryptographically signed preview session tokens", async () => {
      const signed = createSignedSessionToken({
        id: "admin-signed",
        name: "Signed Admin",
        email: "signed@sketch.test",
        role: "master_admin",
      });
      mockState.cookieGet.mockReturnValue({ value: signed });

      const result = await verifyAdminSession();
      expect(result.isAuthenticated).toBe(true);
      expect(result.isAdmin).toBe(true);
      expect(result.user?.id).toBe("admin-signed");
      expect(result.user?.role).toBe("master_admin");
    });
  });

  describe("3. Export server action RBAC enforcement", () => {
    it("rejects roles without exports:download permission", async () => {
      const staffToken = createSignedSessionToken({
        id: "staff-1",
        name: "Staff",
        email: "staff@sketch.test",
        role: "attendance_staff",
      });
      mockState.cookieGet.mockReturnValue({ value: staffToken });

      const res = await exportRosterDataAction({ dataset: "participants" });
      expect(res).toMatchObject({ success: false, error: "FORBIDDEN" });
    });

    it("rejects roles without audit:view when exporting audit dataset", async () => {
      const managerToken = createSignedSessionToken({
        id: "mgr-1",
        name: "Manager",
        email: "mgr@sketch.test",
        role: "event_manager",
      });
      mockState.cookieGet.mockReturnValue({ value: managerToken });

      const participantsRes = await exportRosterDataAction({ dataset: "participants" });
      expect(participantsRes.success).toBe(true);

      const auditRes = await exportRosterDataAction({ dataset: "audit" });
      expect(auditRes).toMatchObject({ success: false, error: "FORBIDDEN" });
    });

    it("allows master_admin to export audit dataset", async () => {
      const adminToken = createSignedSessionToken({
        id: "admin-1",
        name: "Master",
        email: "master@sketch.test",
        role: "master_admin",
      });
      mockState.cookieGet.mockReturnValue({ value: adminToken });

      const auditRes = await exportRosterDataAction({ dataset: "audit" });
      expect(auditRes.success).toBe(true);
    });
  });

  describe("4. Events count route authentication & error sanitization", () => {
    it("returns 401 when unauthenticated", async () => {
      mockState.cookieGet.mockReturnValue(undefined);
      const res = await getEventsCount();
      expect(res.status).toBe(401);
    });

    it("returns 200 when authenticated and does not leak raw error.message on 500", async () => {
      const token = createSignedSessionToken({
        id: "admin-1",
        name: "Master",
        email: "master@sketch.test",
        role: "master_admin",
      });
      mockState.cookieGet.mockReturnValue({ value: token });

      const okRes = await getEventsCount();
      expect(okRes.status).toBe(200);
      const okJson = await okRes.json();
      expect(okJson).toEqual({ count: 42, isPreview: true, success: true });

      mockState.repository.getEventCount.mockRejectedValueOnce(
        new Error("SENSITIVE_DB_CONNECTION_STRING_LEAK")
      );
      const errRes = await getEventsCount();
      expect(errRes.status).toBe(500);
      const errJson = await errRes.json();
      expect(errJson.error).toBe("Failed to count events");
      expect(JSON.stringify(errJson)).not.toContain("SENSITIVE_DB_CONNECTION_STRING_LEAK");
    });
  });

  describe("5. SettingsPage Rules of Hooks", () => {
    it("renders AccessDenied for non-master_admin and settings UI for master_admin without hook violations", () => {
      mockState.useAuthValue = {
        user: {
          id: "u-1",
          name: "Manager",
          email: "mgr@sketch.test",
          role: "event_manager",
        },
        isLoading: false,
      };
      const deniedHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(ThemeProvider, null, React.createElement(SettingsPage))
      );
      expect(deniedHtml).toContain("System Settings &amp; Infrastructure");

      mockState.useAuthValue = {
        user: {
          id: "u-2",
          name: "Master",
          email: "master@sketch.test",
          role: "master_admin",
        },
        isLoading: false,
      };
      const allowedHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(ThemeProvider, null, React.createElement(SettingsPage))
      );
      expect(allowedHtml).toContain("System Settings &amp; Preferences");
    });
  });

  describe("6. Dynamic getAppEnv().appUrl usage", () => {
    it("uses getAppEnv().appUrl in admin-alerts.ts instead of hardcoded vercel URL", async () => {
      const sentCalls: Array<{ html: string; text: string }> = [];
      const customAdapter = {
        name: "capture",
        sendEmail: vi.fn(async (opts: any) => {
          sentCalls.push({ html: opts.html, text: opts.text });
          return { success: true, messageId: "id-1" };
        }),
      };

      const res = await dispatchAdminAlert(
        {
          category: "DATABASE_ANOMALY",
          title: "Test Alert",
          details: "Details",
        },
        customAdapter
      );

      expect(res.sent).toBe(true);
      expect(sentCalls[0].html).toContain("https://custom-sketch.example.com/ops/gateway");
      expect(sentCalls[0].text).toContain("https://custom-sketch.example.com/ops/gateway");
      expect(sentCalls[0].html).not.toContain("sketchhub-liard.vercel.app");
    });

    it("uses getAppEnv().appUrl for QR verification URLs in both certificate PDF routes", async () => {
      const adminToken = createSignedSessionToken({
        id: "admin-1",
        name: "Master",
        email: "master@sketch.test",
        role: "master_admin",
      });
      mockState.cookieGet.mockReturnValue({ value: adminToken });

      mockState.repository.listCertificates.mockResolvedValueOnce([
        {
          id: "cert-1",
          certificateNumber: "CERT-2026-001",
          recipientName: "Jane Doe",
          eventTitle: "Design Summit",
          issuedAt: "2026-01-15T00:00:00Z",
          status: "issued",
        },
      ]);

      const adminPdfRes = await getCertificatePdfById(
        new Request("http://localhost/api/certificates/cert-1/pdf"),
        { params: Promise.resolve({ id: "cert-1" }) }
      );
      expect(adminPdfRes.status).toBe(200);
      expect(mockState.qrToBuffer).toHaveBeenCalledWith(
        "https://custom-sketch.example.com/certificates/verify/CERT-2026-001",
        expect.any(Object)
      );

      mockState.qrToBuffer.mockClear();
      mockState.repository.verifyCertificate.mockResolvedValueOnce({
        isValid: true,
        status: "issued",
        certificateNumber: "CERT-2026-002",
        recipientName: "John Doe",
        eventTitle: "Design Summit",
        issuedAt: "2026-01-15T00:00:00Z",
      });

      const publicPdfRes = await getPublicCertificatePdf(
        new Request("http://localhost/api/certificates/verify/CERT-2026-002/pdf"),
        { params: Promise.resolve({ number: "CERT-2026-002" }) }
      );
      expect(publicPdfRes.status).toBe(200);
      expect(mockState.qrToBuffer).toHaveBeenCalledWith(
        "https://custom-sketch.example.com/certificates/verify/CERT-2026-002",
        expect.any(Object)
      );
    });
  });
});
