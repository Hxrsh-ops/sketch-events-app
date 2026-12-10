import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAppEnv } from "@/lib/env";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import {
  checkLoginRateLimit,
  clearRateLimit,
  createSignedSessionToken,
  recordFailedLogin,
} from "@/lib/auth/temporary-admin";
import { MOCK_ADMIN_USER } from "@/lib/mock-data";

const PreviewSessionSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(4, "Password must be at least 4 characters."),
});

/**
 * POST /api/auth/preview-session
 *
 * Explicit, rate-limited authentication endpoint strictly scoped to offline preview mode.
 * Hard-fails closed with HTTP 403 whenever APP_MODE is production or a real Supabase URL is active.
 */
export async function POST(request: NextRequest) {
  const env = getAppEnv();
  if (env.mode !== "preview" || Boolean(env.supabaseUrl)) {
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_AUTH_DISABLED_IN_PRODUCTION",
        message: "Preview session authentication is disabled outside offline preview mode.",
      },
      { status: 403 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limitStatus = checkLoginRateLimit(`preview-auth:${forwardedFor}`);
  if (limitStatus.isLimited) {
    return NextResponse.json(
      {
        success: false,
        error: "RATE_LIMITED",
        message: `Too many sign-in attempts. Retry in ${limitStatus.retryAfterSeconds ?? 60} seconds.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    recordFailedLogin(`preview-auth:${forwardedFor}`);
    return NextResponse.json(
      { success: false, error: "INVALID_JSON", message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = PreviewSessionSchema.safeParse(body);
  if (!parsed.success) {
    recordFailedLogin(`preview-auth:${forwardedFor}`);
    return NextResponse.json(
      {
        success: false,
        error: "VALIDATION_FAILED",
        message: parsed.error.issues[0]?.message || "Invalid preview credentials.",
      },
      { status: 400 }
    );
  }

  clearRateLimit(`preview-auth:${forwardedFor}`);

  const cleanEmail = parsed.data.email.toLowerCase();
  const displayName =
    cleanEmail === MOCK_ADMIN_USER.email.toLowerCase()
      ? MOCK_ADMIN_USER.name
      : cleanEmail.split("@")[0] || "Preview Admin";

  const token = createSignedSessionToken({
    id: MOCK_ADMIN_USER.id,
    name: displayName,
    email: cleanEmail,
    role: MOCK_ADMIN_USER.role,
  });

  const response = NextResponse.json({
    success: true,
    mode: "preview",
    user: {
      id: MOCK_ADMIN_USER.id,
      name: displayName,
      email: cleanEmail,
      role: MOCK_ADMIN_USER.role,
    },
  });

  response.cookies.set(PREVIEW_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  return response;
}
