import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import React from "react";
import ReactDOMServer from "react-dom/server";
import { NextRequest } from "next/server";

vi.mock("next/font/google", () => ({
  Manrope: () => ({ variable: "--font-manrope" }),
  Inter: () => ({ variable: "--font-inter" }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import RootLayout from "@/app/layout";
import PublicLayout from "@/app/(public)/layout";
import { proxy } from "@/proxy";
import {
  isPlaceholderSupabaseUrl,
  resolveEffectiveAuthMode,
} from "@/lib/auth/auth-errors";
import { SketchRepository } from "@/lib/supabase/repository";
import { MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { resetAppEnvCache } from "@/lib/env";

describe("QA Bug Regressions — Layout & Test Hygiene", () => {
  describe("Bug #8a: React 19 <script> tag removal in src/app/layout.tsx", () => {
    const layoutPath = path.resolve(process.cwd(), "src/app/layout.tsx");
    const layoutSource = fs.readFileSync(layoutPath, "utf-8");

    it("does NOT contain raw <script id=\"sketch-theme-initializer\"> in src/app/layout.tsx", () => {
      expect(layoutSource).not.toContain('id="sketch-theme-initializer"');
      expect(layoutSource).not.toContain("THEME_INITIALIZER_SCRIPT");
      expect(layoutSource).not.toMatch(/<script\b/i);
    });

    it("renders <html> in light mode without any inline <script> tag", () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(
          RootLayout,
          null,
          React.createElement("main", { "data-testid": "page" }, "SketchHUB")
        )
      );

      expect(html).not.toContain("<script");
      expect(html).not.toContain("sketch-theme-initializer");
      expect(html).toContain("color-scheme:light");

      const htmlTagMatch = html.match(/<html[^>]*>/i);
      expect(htmlTagMatch).not.toBeNull();
      expect(htmlTagMatch?.[0]).not.toMatch(/\bdark\b/);
    });
  });

  describe("Bug #8b: Placeholder Supabase credentials skip live DB E2E test", () => {
    const e2eTestPath = path.resolve(
      process.cwd(),
      "src/__tests__/e2e-real-life-event-cycle.test.ts"
    );
    const e2eSource = fs.readFileSync(e2eTestPath, "utf-8");

    it("guards isLiveDb against .env.example placeholder URLs and keys", () => {
      expect(e2eSource).toContain("your-project-ref");
      expect(e2eSource).toContain("example.supabase.co");
      expect(e2eSource).toContain("your-anon-key");
      expect(e2eSource).toContain("your-service-role-key");
      expect(e2eSource).toContain("isPlaceholderSupabaseValue");
    });

    it("evaluates placeholder values from .env.example as non-live", () => {
      const envExamplePath = path.resolve(process.cwd(), ".env.example");
      const envExample = fs.readFileSync(envExamplePath, "utf-8");

      const extractEnvValue = (key: string): string => {
        const match = envExample.match(new RegExp(`^${key}=(.+)$`, "m"));
        return match ? match[1].trim() : "";
      };

      const isPlaceholder = (value: string | undefined): boolean => {
        if (!value) return true;
        const normalized = value.trim().toLowerCase();
        if (!normalized) return true;
        return (
          normalized.includes("your-project-ref") ||
          normalized.includes("example.supabase.co") ||
          normalized.includes("your-supabase-") ||
          normalized.includes("your-anon-key") ||
          normalized.includes("your-service-role-key") ||
          normalized.includes("placeholder")
        );
      };

      const exampleUrl = extractEnvValue("NEXT_PUBLIC_SUPABASE_URL");
      const exampleAnon = extractEnvValue("NEXT_PUBLIC_SUPABASE_ANON_KEY");
      const exampleService = extractEnvValue("SUPABASE_SERVICE_ROLE_KEY");

      expect(isPlaceholder(exampleUrl)).toBe(true);
      expect(isPlaceholder(exampleAnon)).toBe(true);
      expect(isPlaceholder(exampleService)).toBe(true);
      expect(isPlaceholder("https://your-project-ref.supabase.co")).toBe(true);
      expect(isPlaceholder("https://example.supabase.co")).toBe(true);
      expect(isPlaceholder("your-anon-key")).toBe(true);
      expect(isPlaceholder("your-service-role-key")).toBe(true);
      expect(isPlaceholder("")).toBe(true);
      expect(isPlaceholder(undefined)).toBe(true);

      // Valid live values must NOT be treated as placeholders
      expect(isPlaceholder("http://127.0.0.1:54321")).toBe(false);
      expect(isPlaceholder("https://realprojectref.supabase.co")).toBe(false);
      expect(isPlaceholder("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid")).toBe(false);
    });
  });

  describe("Bug #1: Placeholder Supabase URL detection & effective auth mode resolution", () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
      resetAppEnvCache();
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      resetAppEnvCache();
      process.env = { ...originalEnv };
    });

    it("detects placeholder and missing Supabase URLs accurately", () => {
      expect(isPlaceholderSupabaseUrl(undefined)).toBe(true);
      expect(isPlaceholderSupabaseUrl("")).toBe(true);
      expect(isPlaceholderSupabaseUrl("https://your-project-ref.supabase.co")).toBe(true);
      expect(isPlaceholderSupabaseUrl("https://example.supabase.co")).toBe(true);
      expect(isPlaceholderSupabaseUrl("https://realproj.supabase.co")).toBe(false);
    });

    it("resolves preview mode when placeholder Supabase URL or APP_MODE=preview is set", () => {
      process.env.APP_MODE = "preview";
      expect(resolveEffectiveAuthMode("https://realproj.supabase.co")).toBe("preview");

      delete process.env.APP_MODE;
      delete process.env.NEXT_PUBLIC_APP_MODE;
      expect(resolveEffectiveAuthMode("https://your-project-ref.supabase.co")).toBe("preview");
      expect(resolveEffectiveAuthMode("https://realproj.supabase.co")).toBe("production");
    });
  });

  describe("Bug #2: Preview ticket bearer token validation & complete templateDesign", () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
      resetAppEnvCache();
      process.env = { ...originalEnv, APP_MODE: "preview", NEXT_PUBLIC_APP_MODE: "preview" };
    });

    afterEach(() => {
      resetAppEnvCache();
      process.env = { ...originalEnv };
    });

    it("returns null for arbitrary/unknown tokens so /tickets/[token] yields 404", async () => {
      const result = await SketchRepository.getTicketByBearerToken("invalid-token-123");
      expect(result).toBeNull();
    });

    it("returns a valid ticket with full templateDesign (canvas/theme/stub/qr/elements) for a known preview token", async () => {
      const known = MOCK_PARTICIPANTS[0];
      const result = await SketchRepository.getTicketByBearerToken(`PREVIEW-TKT-${known.registrationId}`);
      expect(result).not.toBeNull();
      expect(result?.templateDesign?.canvas).toBeDefined();
      expect(result?.templateDesign?.theme).toBeDefined();
      expect(result?.templateDesign?.stub).toBeDefined();
      expect(result?.templateDesign?.qr).toBeDefined();
      expect(Array.isArray(result?.templateDesign?.elements)).toBe(true);
    });
  });

  describe("Bug #3 & Bug #6: Proxy bypass for public certificate verify PDF and stealth /login 404", () => {
    it("allows /api/certificates/verify/[number]/pdf through without redirecting to /ops/gateway", async () => {
      const req = new NextRequest("http://localhost:3000/api/certificates/verify/CERT-TEST-001/pdf");
      const res = await proxy(req);
      expect(res.headers.get("location")).toBeNull();
      expect(res.status).toBe(200);
    });

    it("allows /login through so (auth)/login/page.tsx returns HTTP 404 instead of redirecting", async () => {
      const req = new NextRequest("http://localhost:3000/login");
      const res = await proxy(req);
      expect(res.headers.get("location")).toBeNull();
      expect(res.status).toBe(200);
    });
  });

  describe("Bug #4 & Bug #7: Dynamic future mock event dates & matching heroCardConfig.bubbleText", () => {
    it("keeps active mock events in the future while preserving completed event status", () => {
      const now = Date.now();
      const activeSlugs = [
        "diet-code-2026",
        "design-sprint-2026",
        "prompt-to-prototype",
        "typography-motion-expo",
      ];

      for (const slug of activeSlugs) {
        const evt = MOCK_EVENTS.find((e) => e.slug === slug);
        expect(evt).toBeDefined();
        expect(new Date(evt!.startDate).getTime()).toBeGreaterThan(now);
        expect(new Date(evt!.endDate).getTime()).toBeGreaterThan(now);
      }

      const completedEvt = MOCK_EVENTS.find((e) => e.slug === "visual-storytelling-workshop");
      expect(completedEvt?.lifecycle).toBe("completed");
    });

    it("matches heroCardConfig.bubbleText venue to each event's own venue", () => {
      const expectedVenues: Record<string, string> = {
        "diet-code-2026": "Tech Park Lab 3",
        "design-sprint-2026": "Design Lab Studio A & B",
        "prompt-to-prototype": "Auditorium Hall 2",
      };
      for (const [slug, expectedVenue] of Object.entries(expectedVenues)) {
        const evt = MOCK_EVENTS.find((e) => e.slug === slug);
        expect(evt).toBeDefined();
        expect(evt?.heroCardConfig?.bubbleText).toContain(expectedVenue);
      }
    });
  });

  describe("Bug #5: Public header SketchHUB logo does not leak to /ops/gateway", () => {
    it("renders SketchHUB header branding as a non-navigating element without href=\"/\"", () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(PublicLayout, null, React.createElement("div", null, "Event Content"))
      );
      expect(html).toContain("SketchHUB");
      expect(html).not.toContain('href="/"');
    });
  });
});
