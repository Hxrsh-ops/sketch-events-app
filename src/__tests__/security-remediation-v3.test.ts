import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { POST as previewSessionPost } from "@/app/api/auth/preview-session/route";
import { POST as previewLoginPost } from "@/app/api/auth/preview-login/route";
import {
  createSignedSessionToken,
  verifySignedSessionToken,
  validateSessionSecret,
  isSessionSecretConfigured,
  resetRateLimits,
} from "@/lib/auth/temporary-admin";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/session";
import { resetAppEnvCache } from "@/lib/env";
import {
  embedDesignBackgroundImage,
  generateCertificatePdf,
  isUnsafeIpAddress,
  MAX_PDF_BG_IMAGE_BYTES,
  validateRemotePdfImageUrl,
} from "@/lib/pdf/pass-and-cert-pdf";

const VALID_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

describe("Security Remediation v3: Preview Session, Secret Signing & PDF SSRF", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetAppEnvCache();
    resetRateLimits();
    process.env = { ...originalEnv };
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    delete process.env.ALLOW_LOCAL_PREVIEW_AUTH;
    delete process.env.PREVIEW_ADMIN_EMAIL;
    delete process.env.PREVIEW_ADMIN_PASSWORD;
    delete process.env.PREVIEW_ADMIN_ROLE;
    delete process.env.SESSION_SECRET;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.ALLOWED_PDF_IMAGE_HOSTS;
  });

  afterEach(() => {
    resetAppEnvCache();
    resetRateLimits();
    process.env = { ...originalEnv };
  });

  describe("1. /api/auth/preview-session & /api/auth/preview-login fail-closed guards", () => {
    it("permanently rejects /api/auth/preview-login with HTTP 403 AUTH_BYPASS_DISABLED", async () => {
      process.env.APP_MODE = "preview";
      process.env.ALLOW_LOCAL_PREVIEW_AUTH = "true";
      const res = await previewLoginPost();
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("AUTH_BYPASS_DISABLED");
      expect(res.headers.get("set-cookie")).toBeNull();
    });

    it("rejects arbitrary submitted email/password without explicit local preview opt-in", async () => {
      process.env.APP_MODE = "preview";
      process.env.SESSION_SECRET = "qa-strong-random-session-secret-32-chars!";

      const req = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "attacker@evil.com", password: "password123" }),
      });

      const res = await previewSessionPost(req);
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toBe("PREVIEW_AUTH_DISABLED");
      expect(res.headers.get("set-cookie")).toBeNull();
    });

    it("forbids /api/auth/preview-session in NODE_ENV=production and deployed Vercel preview environments", async () => {
      process.env.APP_MODE = "preview";
      process.env.ALLOW_LOCAL_PREVIEW_AUTH = "true";
      process.env.PREVIEW_ADMIN_EMAIL = "local@sketch.local";
      process.env.PREVIEW_ADMIN_PASSWORD = "LocalStrongPassword!99";
      process.env.SESSION_SECRET = "qa-strong-random-session-secret-32-chars!";

      // Deployed Vercel Preview (even if APP_MODE=preview)
      process.env.VERCEL = "1";
      process.env.VERCEL_ENV = "preview";
      const vercelReq = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "local@sketch.local",
          password: "LocalStrongPassword!99",
        }),
      });
      const vercelRes = await previewSessionPost(vercelReq);
      expect(vercelRes.status).toBe(403);
      expect(vercelRes.headers.get("set-cookie")).toBeNull();

      // Non-localhost host header (deployed origin)
      delete process.env.VERCEL;
      delete process.env.VERCEL_ENV;
      const remoteHostReq = new NextRequest(
        "https://sketchhub-preview.vercel.app/api/auth/preview-session",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "local@sketch.local",
            password: "LocalStrongPassword!99",
          }),
        }
      );
      const remoteHostRes = await previewSessionPost(remoteHostReq);
      expect(remoteHostRes.status).toBe(403);

      // Production NODE_ENV
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      const prodReq = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "local@sketch.local",
          password: "LocalStrongPassword!99",
        }),
      });
      const prodRes = await previewSessionPost(prodReq);
      expect(prodRes.status).toBe(403);
    });

    it("fails closed when local credentials or SESSION_SECRET are missing or placeholder", async () => {
      process.env.APP_MODE = "preview";
      process.env.ALLOW_LOCAL_PREVIEW_AUTH = "true";
      process.env.PREVIEW_ADMIN_EMAIL = "local@sketch.local";
      process.env.PREVIEW_ADMIN_PASSWORD = "LocalStrongPassword!99";
      // SESSION_SECRET missing

      const req = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "local@sketch.local",
          password: "LocalStrongPassword!99",
        }),
      });
      const res = await previewSessionPost(req);
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe("PREVIEW_AUTH_NOT_CONFIGURED");
    });

    it("rejects invalid credentials (401) and accepts only explicitly configured local credentials", async () => {
      process.env.APP_MODE = "preview";
      process.env.ALLOW_LOCAL_PREVIEW_AUTH = "true";
      process.env.PREVIEW_ADMIN_EMAIL = "local@sketch.local";
      process.env.PREVIEW_ADMIN_PASSWORD = "LocalStrongPassword!99";
      process.env.PREVIEW_ADMIN_ROLE = "event_manager";
      process.env.SESSION_SECRET = "qa-strong-random-session-secret-32-chars!";

      const badReq = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "127.0.0.1" },
        body: JSON.stringify({ email: "attacker@evil.com", password: "WrongPassword!99" }),
      });
      const badRes = await previewSessionPost(badReq);
      expect(badRes.status).toBe(401);
      expect(badRes.headers.get("set-cookie")).toBeNull();

      const goodReq = new NextRequest("http://localhost:3000/api/auth/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "127.0.0.1" },
        body: JSON.stringify({
          email: "local@sketch.local",
          password: "LocalStrongPassword!99",
        }),
      });
      const goodRes = await previewSessionPost(goodReq);
      expect(goodRes.status).toBe(200);
      const body = await goodRes.json();
      expect(body.user.email).toBe("local@sketch.local");
      expect(body.user.role).toBe("event_manager");
      const cookie = goodRes.headers.get("set-cookie");
      expect(cookie).toContain(PREVIEW_SESSION_COOKIE);
      expect(cookie).toContain("HttpOnly");
    });
  });

  describe("2. Session signing secret validation & fail-closed behavior", () => {
    it("never uses CRON_SECRET or hardcoded fallbacks when SESSION_SECRET is missing", () => {
      process.env.CRON_SECRET = "cron-secret-that-must-never-sign-sessions-32-chars";
      expect(isSessionSecretConfigured()).toBe(false);

      expect(() =>
        createSignedSessionToken({
          id: "adm-1",
          name: "Admin",
          email: "adm@sketch.test",
          role: "master_admin",
        })
      ).toThrow(/SESSION_SECRET/i);

      expect(verifySignedSessionToken("Zm9v.YmFy")).toBeNull();
    });

    it("rejects weak, short, low-entropy, or placeholder SESSION_SECRET values without leaking secrets", () => {
      expect(validateSessionSecret(undefined).valid).toBe(false);
      expect(validateSessionSecret("too-short-secret").valid).toBe(false);
      expect(validateSessionSecret("your-session-secret-placeholder-123456").valid).toBe(false);
      expect(validateSessionSecret("sketch-dev-hmac-signing-key-32-chars-minimum").valid).toBe(false);
      expect(validateSessionSecret("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").valid).toBe(false);

      const weakSecret = "too-short-secret-value";
      process.env.SESSION_SECRET = weakSecret;
      try {
        createSignedSessionToken({
          id: "adm-1",
          name: "Admin",
          email: "adm@sketch.test",
          role: "master_admin",
        });
        expect.unreachable("Expected createSignedSessionToken to throw");
      } catch (err: any) {
        expect(String(err.message)).not.toContain(weakSecret);
      }
    });

    it("accepts a strong SESSION_SECRET and validates signed tokens", () => {
      process.env.SESSION_SECRET = "prod-grade-random-session-secret-0123456789abcdef";
      expect(isSessionSecretConfigured()).toBe(true);

      const token = createSignedSessionToken({
        id: "adm-valid",
        name: "Valid Admin",
        email: "valid@sketch.org",
        role: "master_admin",
      });
      const verified = verifySignedSessionToken(token);
      expect(verified?.id).toBe("adm-valid");
      expect(verified?.role).toBe("master_admin");
    });
  });

  describe("3. PDF background image SSRF & response validation protections", () => {
    it("identifies private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses as unsafe", () => {
      const unsafeIps = [
        "127.0.0.1",
        "10.0.0.1",
        "172.16.0.5",
        "192.168.1.10",
        "169.254.169.254",
        "100.64.0.1",
        "0.0.0.0",
        "::1",
        "::",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "::ffff:7f00:1",
        "::ffff:a9fe:a9fe",
      ];
      for (const ip of unsafeIps) {
        expect(isUnsafeIpAddress(ip)).toBe(true);
      }
      expect(isUnsafeIpAddress("151.101.1.69")).toBe(false);
    });

    it("blocks malicious schemes, localhost, metadata URLs, credentials, untrusted domains, and DNS rebinding", async () => {
      const blockedUrls = [
        "http://abc123.supabase.co/storage/v1/object/public/ticket-assets/bg.png",
        "https://localhost/bg.png",
        "https://127.0.0.1/bg.png",
        "https://169.254.169.254/latest/meta-data/",
        "https://[::1]/bg.png",
        "https://[::ffff:127.0.0.1]/bg.png",
        "https://user:pass@abc123.supabase.co/bg.png",
        "https://abc123.supabase.co:8443/bg.png",
        "https://evil-attacker.example.com/bg.png",
        "file:///etc/passwd",
      ];

      const publicLookup = async () => [{ address: "151.101.1.69" }];
      for (const url of blockedUrls) {
        expect(await validateRemotePdfImageUrl(url, publicLookup)).toBeNull();
      }

      // DNS rebinding to loopback or metadata IP must fail even for approved Supabase domain
      const rebindLookup = async () => [{ address: "169.254.169.254" }];
      expect(
        await validateRemotePdfImageUrl(
          "https://abc123.supabase.co/storage/v1/object/public/ticket-assets/bg.png",
          rebindLookup
        )
      ).toBeNull();
    });

    it("blocks HTTP redirects, invalid MIME/magic content, and oversized responses while allowing valid PNGs", async () => {
      const pdf = await PDFDocument.create();
      const publicLookup = async () => [{ address: "104.18.10.1" }];
      const trustedUrl =
        "https://abc123.supabase.co/storage/v1/object/public/ticket-assets/bg.png";

      // 1. Redirect-based SSRF rejected
      const redirectFetch = async () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://169.254.169.254/latest/meta-data/" },
        });
      expect(
        await embedDesignBackgroundImage(pdf, trustedUrl, {
          lookup: publicLookup,
          fetchImpl: redirectFetch as any,
        })
      ).toBeNull();

      // 2. HTML disguised or non-image MIME rejected
      const htmlFetch = async () =>
        new Response(VALID_PNG_BYTES, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      expect(
        await embedDesignBackgroundImage(pdf, trustedUrl, {
          lookup: publicLookup,
          fetchImpl: htmlFetch as any,
        })
      ).toBeNull();

      // 3. Oversized Content-Length rejected
      const bigHeaderFetch = async () =>
        new Response(VALID_PNG_BYTES, {
          status: 200,
          headers: {
            "content-type": "image/png",
            "content-length": String(MAX_PDF_BG_IMAGE_BYTES + 1),
          },
        });
      expect(
        await embedDesignBackgroundImage(pdf, trustedUrl, {
          lookup: publicLookup,
          fetchImpl: bigHeaderFetch as any,
        })
      ).toBeNull();

      // 4. Oversized streamed payload without Content-Length rejected
      const overStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(MAX_PDF_BG_IMAGE_BYTES + 128));
          controller.close();
        },
      });
      const bigStreamFetch = async () =>
        new Response(overStream, {
          status: 200,
          headers: { "content-type": "image/png" },
        });
      expect(
        await embedDesignBackgroundImage(pdf, trustedUrl, {
          lookup: publicLookup,
          fetchImpl: bigStreamFetch as any,
        })
      ).toBeNull();

      // 5. Valid trusted PNG loads cleanly
      const validFetch = async () =>
        new Response(VALID_PNG_BYTES, {
          status: 200,
          headers: {
            "content-type": "image/png",
            "content-length": String(VALID_PNG_BYTES.length),
          },
        });
      const embedded = await embedDesignBackgroundImage(pdf, trustedUrl, {
        lookup: publicLookup,
        fetchImpl: validFetch as any,
      });
      expect(embedded).not.toBeNull();
    });

    it("never crashes certificate PDF generation when backgroundImage fails SSRF check", async () => {
      const buf = await generateCertificatePdf({
        recipientName: "Priya Nair",
        eventTitle: "SketchHUB QA",
        certificateNumber: "SKT-SSRF-SAFE-1",
        issuedAt: "2026-12-01T00:00:00Z",
        verifyUrl: "https://sketchhub.example/certificates/verify/SKT-SSRF-SAFE-1",
        design: {
          canvas: { width: 842, height: 595, unit: "px" },
          theme: {
            background: "#0B0E13",
            textColor: "#FFFFFF",
            accentColor: "#E5B84B",
            borderColor: "#8A6D29",
            fontFamily: "serif",
          },
          backgroundImage: {
            url: "http://169.254.169.254/latest/meta-data/",
            fit: "cover",
          },
          elements: [],
        },
      });

      const doc = await PDFDocument.load(buf);
      expect(doc.getPageCount()).toBe(1);
    });
  });
});
