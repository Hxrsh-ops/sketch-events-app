import { describe, it, expect, vi } from "vitest";
import fs from "fs";
import path from "path";
import React from "react";
import ReactDOMServer from "react-dom/server";

vi.mock("next/font/google", () => ({
  Manrope: () => ({ variable: "--font-manrope" }),
  Inter: () => ({ variable: "--font-inter" }),
}));

import RootLayout from "@/app/layout";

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
});
