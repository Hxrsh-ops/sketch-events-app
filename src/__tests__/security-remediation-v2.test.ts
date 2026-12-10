import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import crypto from "crypto";
import { updateSession } from "@/lib/supabase/middleware";
import { resetAppEnvCache } from "@/lib/env";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import {
  createSignedSessionToken,
  verifySignedSessionToken,
} from "@/lib/auth/temporary-admin";
import { verifyAdminSession } from "@/lib/auth/session";
import { exportRosterDataAction } from "@/app/actions/export-actions";
import { GET as getEventCountRoute } from "@/app/api/events/count/route";
import { POST as previewLogoutRoute } from "@/app/api/auth/preview-logout/route";
import { SketchRepository } from "@/lib/supabase/repository";
import * as sessionModule from "@/lib/auth/session";

describe("Security Remediation v2 Regression Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetAppEnvCache();
    process.env = { ...originalEnv };
    process.env.SESSION_SECRET = "qa-test-session-signing-secret-32-chars-min";
    vi.restoreAllMocks();
  });

  describe("1. Middleware dot-bypass, encoded paths, headers & redirects", () => {
    beforeEach(() => {
      process.env.APP_MODE = "preview";
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    });

    it("rejects unauthenticated requests to dotted admin & nested routes", async () => {
      const paths = [
        "/events/report.json",
        "/events/2026.1/settings",
        "/settings/config.yaml",
        "/admin/v1.0/export.csv",
        "/events/%2e%2e/settings",
        "/events/%252e%252e/audit",
      ];

      for (const path of paths) {
        const req = new NextRequest(`http://localhost:3000${path}`);
        const res = await updateSession(req);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toContain("/ops/gateway");
        expect(res.headers.get("Cache-Control")).toContain("no-store");
        expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
      }
    });

    it("returns 401 JSON with no-store & X-Robots-Tag on unauthenticated dotted API routes", async () => {
      const apiReq = new NextRequest("http://localhost:3000/api/v1.0/events/count.json");
      const res = await updateSession(apiReq);
      expect(res.status).toBe(401);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
      const body = await res.json();
      expect(String(body.error)).toMatch(/unauthorized/i);
    });

    it("rewrites unauthenticated / to public /explore while leaving public routes accessible", async () => {
      const rootReq = new NextRequest("http://localhost:3000/");
      const rootRes = await updateSession(rootReq);
      expect(rootRes.status).toBe(200);
      expect(rootRes.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/explore");

      const exploreReq = new NextRequest("http://localhost:3000/explore");
      const exploreRes = await updateSession(exploreReq);
      expect(exploreRes.status).toBe(200);

      const publicEventReq = new NextRequest("http://localhost:3000/e/diet-code-2026");
      const publicEventRes = await updateSession(publicEventReq);
      expect(publicEventRes.status).toBe(200);
    });

    it("sanitizes malicious redirect parameters on /ops/gateway redirects", async () => {
      const signedToken = createSignedSessionToken({
        id: "admin-1",
        name: "Admin",
        email: "admin@sketch.test",
        role: "master_admin",
      });

      const evilTargets = ["//evil.com/phish", "https://evil.com", "/\\evil.com", "//@evil.com"];
      for (const target of evilTargets) {
        const req = new NextRequest(
          `http://localhost:3000/ops/gateway?redirect=${encodeURIComponent(target)}`,
          {
            headers: { cookie: `${PREVIEW_SESSION_COOKIE}=${signedToken}` },
          }
        );
        const res = await updateSession(req);
        expect(res.status).toBe(307);
        expect(res.headers.get("location")).toBe("http://localhost:3000/");
      }

      const validReq = new NextRequest(
        "http://localhost:3000/ops/gateway?redirect=%2Fevents%3Ftab%3Dopen",
        {
          headers: { cookie: `${PREVIEW_SESSION_COOKIE}=${signedToken}` },
        }
      );
      const validRes = await updateSession(validReq);
      expect(validRes.status).toBe(307);
      expect(validRes.headers.get("location")).toBe("http://localhost:3000/events?tab=open");

      // Self-redirect loop prevention
      const selfRedirectReq = new NextRequest(
        "http://localhost:3000/ops/gateway?redirect=%2Fops%2Fgateway",
        { headers: { cookie: `${PREVIEW_SESSION_COOKIE}=${signedToken}` } }
      );
      const selfRedirectRes = await updateSession(selfRedirectReq);
      expect(selfRedirectRes.status).toBe(307);
      expect(selfRedirectRes.headers.get("location")).toBe("http://localhost:3000/");

      // UUID under /events must go through admin auth instead of redirecting to /e/<uuid>
      const uuidAdminReq = new NextRequest(
        "http://localhost:3000/events/77777777-7777-7777-7777-777777770001"
      );
      const uuidAdminRes = await updateSession(uuidAdminReq);
      expect(uuidAdminRes.status).toBe(307);
      expect(uuidAdminRes.headers.get("location")).toContain("/ops/gateway");

      // Malformed percent-encoding must still normalize backslashes/dot segments
      const malformedTraversalReq = new NextRequest(
        "http://localhost:3000/assets/%ZZ/../../events"
      );
      const malformedTraversalRes = await updateSession(malformedTraversalReq);
      expect(malformedTraversalRes.status).toBe(307);
      expect(malformedTraversalRes.headers.get("location")).toContain("/ops/gateway");
    });

    it("clears preview cookie with protocol-accurate Secure attribute on HTTP vs HTTPS", async () => {
      const httpLogoutReq = new NextRequest("http://localhost:3000/api/auth/preview-logout", {
        method: "POST",
      });
      const httpRes = await previewLogoutRoute(httpLogoutReq);
      expect(httpRes.headers.get("set-cookie")).not.toContain("Secure");

      const httpsLogoutReq = new NextRequest("https://sketchhub.example/api/auth/preview-logout", {
        method: "POST",
      });
      const httpsRes = await previewLogoutRoute(httpsLogoutReq);
      expect(httpsRes.headers.get("set-cookie")).toContain("Secure");
    });

    it("enforces Cache-Control: no-store and X-Robots-Tag on authenticated admin routes", async () => {
      const signedToken = createSignedSessionToken({
        id: "admin-1",
        name: "Admin",
        email: "admin@sketch.test",
        role: "master_admin",
      });

      const req = new NextRequest("http://localhost:3000/events/v1.0", {
        headers: { cookie: `${PREVIEW_SESSION_COOKIE}=${signedToken}` },
      });
      const res = await updateSession(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toContain("no-store");
      expect(res.headers.get("X-Robots-Tag")).toContain("noindex");
    });
  });

  describe("2. Preview session cookie fail-closed verification", () => {
    it("rejects unsigned JSON, tampered signatures, expired tokens & invalid roles", () => {
      const unsignedJson = JSON.stringify({
        id: "1",
        name: "Forged",
        email: "forged@sketch.test",
        role: "master_admin",
      });
      expect(verifySignedSessionToken(unsignedJson)).toBeNull();

      const validToken = createSignedSessionToken({
        id: "1",
        name: "Valid",
        email: "valid@sketch.test",
        role: "event_manager",
      });
      const [payloadB64, sig] = validToken.split(".");
      const tamperedSig = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
      expect(verifySignedSessionToken(`${payloadB64}.${tamperedSig}`)).toBeNull();

      // Expired payload signed with the canonical SESSION_SECRET (Unix seconds)
      process.env.SESSION_SECRET = "test-signing-key-with-at-least-32-chars";
      const nowSec = Math.floor(Date.now() / 1000);
      const expiredPayload = Buffer.from(
        JSON.stringify({
          id: "1",
          name: "Expired",
          email: "expired@sketch.test",
          role: "master_admin",
          iat: nowSec - 3600,
          exp: nowSec - 10,
        })
      ).toString("base64url");
      const expiredSig = crypto
        .createHmac("sha256", process.env.SESSION_SECRET)
        .update(expiredPayload)
        .digest("base64url");
      expect(verifySignedSessionToken(`${expiredPayload}.${expiredSig}`)).toBeNull();

      // Properly signed token with disallowed role claim must fail role validation
      const badRolePayload = Buffer.from(
        JSON.stringify({
          id: "1",
          name: "BadRole",
          email: "bad@sketch.test",
          role: "super_root",
          iat: nowSec,
          exp: nowSec + 3600,
        })
      ).toString("base64url");
      const badRoleSig = crypto
        .createHmac("sha256", process.env.SESSION_SECRET)
        .update(badRolePayload)
        .digest("base64url");
      expect(verifySignedSessionToken(`${badRolePayload}.${badRoleSig}`)).toBeNull();
    });

    it("fails closed in verifyAdminSession when preview cookie is unsigned JSON", async () => {
      process.env.APP_MODE = "preview";
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      const unsignedCookie = JSON.stringify({
        id: "forged",
        name: "Forged",
        email: "forged@sketch.test",
        role: "master_admin",
      });

      vi.resetModules();
      vi.doMock("next/headers", () => ({
        cookies: async () => ({
          get: (name: string) =>
            name === PREVIEW_SESSION_COOKIE ? { value: unsignedCookie } : undefined,
        }),
      }));

      const { verifyAdminSession: dynamicVerifyAdminSession } = await import("@/lib/auth/session");
      const sessionRes = await dynamicVerifyAdminSession();
      expect(sessionRes.isAuthenticated).toBe(false);
      expect(sessionRes.isAdmin).toBe(false);
      expect(sessionRes.user).toBeNull();
    });
  });

  describe("3. Export authorization & audit enforcement", () => {
    it("rejects unauthenticated callers", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: false,
        isAdmin: false,
        isPreview: false,
        user: null,
        error: "UNAUTHENTICATED",
      });

      const res = await exportRosterDataAction({ dataset: "participants", eventId: "all" });
      expect(res.success).toBe(false);
      if (!res.success) expect(res.error).toBe("UNAUTHORIZED");
    });

    it("rejects attendance_staff lacking exports:download permission and audits the attempt", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: {
          id: "staff-1",
          name: "Desk Staff",
          email: "staff@sketch.test",
          role: "attendance_staff",
        },
      });
      const auditSpy = vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

      const res = await exportRosterDataAction({ dataset: "participants", eventId: "all" });
      expect(res.success).toBe(false);
      if (!res.success) expect(res.error).toBe("FORBIDDEN");
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "EXPORT_UNAUTHORIZED_ATTEMPT",
          actorEmail: "staff@sketch.test",
        })
      );
    });

    it("rejects event_manager exporting audit logs without audit:view permission", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: {
          id: "mgr-1",
          name: "Event Manager",
          email: "manager@sketch.test",
          role: "event_manager",
        },
      });
      const auditSpy = vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);

      const res = await exportRosterDataAction({ dataset: "audit", eventId: "all" });
      expect(res.success).toBe(false);
      if (!res.success) expect(res.error).toBe("FORBIDDEN");
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "EXPORT_UNAUTHORIZED_ATTEMPT",
        })
      );
    });

    it("rejects invalid event scope and permits authorized analyst exports", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: {
          id: "analyst-1",
          name: "Analyst",
          email: "analyst@sketch.test",
          role: "analyst",
        },
      });
      vi.spyOn(SketchRepository, "logAudit").mockResolvedValue(undefined as any);
      vi.spyOn(SketchRepository, "getEventById").mockResolvedValue(null);

      const missingEventRes = await exportRosterDataAction({
        dataset: "participants",
        eventId: "non-existent-evt",
      });
      expect(missingEventRes.success).toBe(false);
      if (!missingEventRes.success) expect(missingEventRes.error).toBe("EVENT_NOT_FOUND");

      // Analyst can export participants (exports:download) but NOT audit logs (missing audit:view)
      vi.spyOn(SketchRepository, "listAuditLogs").mockResolvedValue([]);
      const blockedAuditRes = await exportRosterDataAction({ dataset: "audit", eventId: "all" });
      expect(blockedAuditRes.success).toBe(false);
      if (!blockedAuditRes.success) expect(blockedAuditRes.error).toBe("FORBIDDEN");

      // Master Admin with exports:download + audit:view succeeds on audit dataset
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValue({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: {
          id: "master-1",
          name: "Master Admin",
          email: "master@sketch.test",
          role: "master_admin",
        },
      });
      const okAuditRes = await exportRosterDataAction({ dataset: "audit", eventId: "all" });
      expect(okAuditRes.success).toBe(true);
    });
  });

  describe("4. /api/events/count authorization, draft scoping & error masking", () => {
    it("returns 401 when unauthenticated and 403 when non-admin", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValueOnce({
        isAuthenticated: false,
        isAdmin: false,
        isPreview: false,
        user: null,
        error: "UNAUTHENTICATED",
      });
      const unauth = await getEventCountRoute();
      expect(unauth.status).toBe(401);

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValueOnce({
        isAuthenticated: true,
        isAdmin: false,
        isPreview: false,
        user: null,
        error: "NOT_ADMIN",
      });
      const forbidden = await getEventCountRoute();
      expect(forbidden.status).toBe(403);
    });

    it("hides drafts unless authorized with events:edit and masks internal DB errors", async () => {
      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValueOnce({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: { id: "a1", name: "Analyst", email: "a@sketch.test", role: "analyst" },
      });
      const getCountSpy = vi.spyOn(SketchRepository, "getEventCount").mockResolvedValueOnce(4);

      const req = new NextRequest("http://localhost:3000/api/events/count?includeNonPublic=true");
      const res = await getEventCountRoute(req);
      expect(res.status).toBe(200);
      expect(getCountSpy).toHaveBeenCalledWith({ includeDraftAndArchived: false });

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValueOnce({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: true,
        user: { id: "m1", name: "Manager", email: "m@sketch.test", role: "master_admin" },
      });
      getCountSpy.mockResolvedValueOnce(9);
      const authReq = new NextRequest("http://localhost:3000/api/events/count?includeNonPublic=true");
      const authRes = await getEventCountRoute(authReq);
      expect(authRes.status).toBe(200);
      expect(getCountSpy).toHaveBeenLastCalledWith({ includeDraftAndArchived: true });

      vi.spyOn(sessionModule, "verifyAdminSession").mockResolvedValueOnce({
        isAuthenticated: true,
        isAdmin: true,
        isPreview: false,
        user: { id: "m1", name: "Manager", email: "m@sketch.test", role: "master_admin" },
      });
      vi.spyOn(SketchRepository, "getEventCount").mockRejectedValueOnce(
        new Error("FATAL: password authentication failed for user postgres")
      );

      const errRes = await getEventCountRoute(req);
      expect(errRes.status).toBe(500);
      const errBody = await errRes.json();
      expect(errBody.success).toBe(false);
      expect(errBody.error).toBe("Failed to count events");
      expect(JSON.stringify(errBody)).not.toContain("postgres");
      expect(JSON.stringify(errBody)).not.toContain("password");
    });
  });
});
