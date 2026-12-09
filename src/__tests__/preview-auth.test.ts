import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { POST as previewLoginHandler } from "@/app/api/auth/preview-login/route";
import { POST as previewLogoutHandler } from "@/app/api/auth/preview-logout/route";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/session";
import { resetAppEnvCache } from "@/lib/env";

describe("Slice 2.1 & Production Hardening: Preview Authentication Security Gate", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetAppEnvCache();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    resetAppEnvCache();
    process.env = { ...originalEnv };
  });

  it("allows local dev preview login (NODE_ENV !== production + APP_MODE=preview) with HTTP 200 and sets signed HttpOnly cookie", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "test";
    process.env.APP_MODE = "preview";
    process.env.NEXT_PUBLIC_APP_MODE = "preview";

    const response = await previewLoginHandler();
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.isPreview).toBe(true);
    expect(data.user).toBeDefined();

    const setCookieHeader = response.headers.get("set-cookie");
    expect(setCookieHeader).toBeDefined();
    expect(setCookieHeader).toContain(PREVIEW_SESSION_COOKIE);
    expect(setCookieHeader).toContain("HttpOnly");
  });

  it("strictly forbids preview login when NODE_ENV === production even if APP_MODE=preview (returns 403)", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.APP_MODE = "preview";
    process.env.NEXT_PUBLIC_APP_MODE = "preview";

    const response = await previewLoginHandler();
    expect(response.status).toBe(403);

    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe("AUTH_BYPASS_DISABLED");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("strictly forbids preview login in production mode (returns 403)", async () => {
    process.env.APP_MODE = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "dummy-anon-key";

    const response = await previewLoginHandler();
    expect(response.status).toBe(403);

    const json = await response.json();
    expect(json.error).toBe("AUTH_BYPASS_DISABLED");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("strictly forbids preview login when real Supabase credentials are configured without APP_MODE=preview (returns 403)", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "development";
    delete process.env.APP_MODE;
    delete process.env.NEXT_PUBLIC_APP_MODE;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fvnkhzlbvxemwlkmwhbz.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real-anon-key";

    const response = await previewLoginHandler();
    expect(response.status).toBe(403);

    const json = await response.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe("AUTH_BYPASS_DISABLED");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("destroys preview session cookie with maxAge=0 on preview logout", async () => {
    const response = await previewLogoutHandler();
    expect(response.status).toBe(200);

    const setCookieHeader = response.headers.get("set-cookie");
    expect(setCookieHeader).toBeDefined();
    expect(setCookieHeader).toContain(PREVIEW_SESSION_COOKIE);
    expect(setCookieHeader).toContain("Max-Age=0");
  });
});
