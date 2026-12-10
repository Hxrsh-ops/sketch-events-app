import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAppEnv } from "@/lib/env";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import {
  checkLoginRateLimit,
  clearRateLimit,
  createSignedSessionToken,
  isSessionSecretConfigured,
  recordFailedLogin,
} from "@/lib/auth/temporary-admin";
import { AdminRole } from "@/types";

const PreviewSessionSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(4, "Password must be at least 4 characters."),
});

const ALLOWED_LOCAL_ROLES: ReadonlySet<AdminRole> = new Set([
  "master_admin",
  "event_manager",
  "attendance_staff",
  "analyst",
]);

function timingSafeEqualText(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function isLocalhostRequest(request: NextRequest): boolean {
  const urlHost = request.nextUrl?.hostname?.toLowerCase() || "";
  const headerHost = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  const host = urlHost || headerHost;
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function isPlaceholderCredential(val?: string): boolean {
  if (!val) return true;
  const lower = val.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.includes("placeholder") ||
    lower.includes("your_") ||
    lower.includes("your-") ||
    lower.includes("example") ||
    lower === "changeme"
  );
}

/**
 * POST /api/auth/preview-session
 *
 * Restricted solely to explicitly configured local development preview mode.
 * Hard-fails closed with HTTP 403 in production, deployed preview environments
 * (Vercel / non-local hosts), when Supabase is active, when ALLOW_LOCAL_PREVIEW_AUTH
 * is not enabled, or when explicit local credentials / SESSION_SECRET are absent.
 */
export async function POST(request: NextRequest) {
  const env = getAppEnv();
  const isDeployedRuntime =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.VERCEL_ENV);

  if (isDeployedRuntime || env.mode !== "preview" || Boolean(env.supabaseUrl)) {
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_AUTH_DISABLED_IN_PRODUCTION",
        message:
          "Preview session authentication is disabled in production and deployed environments.",
      },
      { status: 403 }
    );
  }

  if (process.env.ALLOW_LOCAL_PREVIEW_AUTH !== "true" || !isLocalhostRequest(request)) {
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_AUTH_DISABLED",
        message:
          "Local preview authentication is disabled unless ALLOW_LOCAL_PREVIEW_AUTH=true on localhost.",
      },
      { status: 403 }
    );
  }

  const configuredEmail = process.env.PREVIEW_ADMIN_EMAIL?.trim().toLowerCase() || "";
  const configuredPassword = process.env.PREVIEW_ADMIN_PASSWORD || "";
  const hasValidConfiguredEmail =
    configuredEmail.length >= 5 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail) &&
    !isPlaceholderCredential(configuredEmail);
  const hasValidConfiguredPassword =
    configuredPassword.length >= 8 && !isPlaceholderCredential(configuredPassword);

  if (!hasValidConfiguredEmail || !hasValidConfiguredPassword || !isSessionSecretConfigured()) {
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_AUTH_NOT_CONFIGURED",
        message:
          "Local preview authentication requires valid PREVIEW_ADMIN_EMAIL, PREVIEW_ADMIN_PASSWORD (8+ chars), and SESSION_SECRET (32+ chars).",
      },
      { status: 403 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rateKey = `preview-auth:${forwardedFor}`;
  const limitStatus = checkLoginRateLimit(rateKey);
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
    recordFailedLogin(rateKey);
    return NextResponse.json(
      { success: false, error: "INVALID_JSON", message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = PreviewSessionSchema.safeParse(body);
  if (!parsed.success) {
    recordFailedLogin(rateKey);
    return NextResponse.json(
      {
        success: false,
        error: "VALIDATION_FAILED",
        message: parsed.error.issues[0]?.message || "Invalid preview credentials.",
      },
      { status: 400 }
    );
  }

  const submittedEmail = parsed.data.email.toLowerCase();
  const submittedPassword = parsed.data.password;

  const emailMatches = timingSafeEqualText(submittedEmail, configuredEmail);
  const passwordMatches = timingSafeEqualText(submittedPassword, configuredPassword);

  if (!emailMatches || !passwordMatches) {
    recordFailedLogin(rateKey);
    return NextResponse.json(
      {
        success: false,
        error: "INVALID_CREDENTIALS",
        message: "Invalid local preview administrator credentials.",
      },
      { status: 401 }
    );
  }

  clearRateLimit(rateKey);

  const rawRole = (process.env.PREVIEW_ADMIN_ROLE?.trim() || "event_manager") as AdminRole;
  const resolvedRole: AdminRole = ALLOWED_LOCAL_ROLES.has(rawRole) ? rawRole : "event_manager";
  const resolvedName = process.env.PREVIEW_ADMIN_NAME?.trim() || "Local Preview Admin";
  const resolvedId = "local-preview-admin";

  let token: string;
  try {
    token = createSignedSessionToken({
      id: resolvedId,
      name: resolvedName,
      email: configuredEmail,
      role: resolvedRole,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_AUTH_NOT_CONFIGURED",
        message: "Session signing secret is missing or invalid.",
      },
      { status: 403 }
    );
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isHttps =
    request.nextUrl?.protocol === "https:" || forwardedProto === "https";

  const response = NextResponse.json({
    success: true,
    mode: "preview",
    user: {
      id: resolvedId,
      name: resolvedName,
      email: configuredEmail,
      role: resolvedRole,
    },
  });

  response.cookies.set(PREVIEW_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  return response;
}
