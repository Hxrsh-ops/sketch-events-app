import { NextResponse } from "next/server";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import { isPlaceholderSupabaseUrl } from "@/lib/auth/auth-errors";
import { createSignedSessionToken } from "@/lib/auth/temporary-admin";
import { MOCK_ADMIN_USER } from "@/lib/mock-data";

/**
 * POST /api/auth/preview-login
 *
 * Security boundary:
 * - PRODUCTION is 100% locked down: if NODE_ENV === "production", or if real
 *   (non-placeholder) Supabase credentials are configured while APP_MODE !== "preview",
 *   ALWAYS return HTTP 403 AUTH_BYPASS_DISABLED.
 * - In local development Preview Mode (NODE_ENV !== "production" and preview mode active),
 *   issues a cryptographically signed HttpOnly `sketch_preview_session` cookie so
 *   developers and testers can access the admin dashboard out-of-the-box.
 */
export async function POST() {
  const isProdNodeEnv = process.env.NODE_ENV === "production";
  const publicMode = process.env.NEXT_PUBLIC_APP_MODE?.trim().toLowerCase();
  const serverMode = process.env.APP_MODE?.trim().toLowerCase();

  const isExplicitPreview = publicMode === "preview" || serverMode === "preview";
  const isExplicitProduction =
    publicMode === "production" || serverMode === "production";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const isPlaceholderKey =
    !supabaseAnonKey ||
    supabaseAnonKey.toLowerCase().includes("your-supabase") ||
    supabaseAnonKey === "your-anon-key-here";
  const hasRealSupabaseCredentials =
    !isPlaceholderSupabaseUrl(supabaseUrl) && !isPlaceholderKey;

  const isPreviewAllowed =
    !isProdNodeEnv &&
    !isExplicitProduction &&
    (isExplicitPreview || !hasRealSupabaseCredentials);

  if (!isPreviewAllowed) {
    return NextResponse.json(
      {
        success: false,
        error: "AUTH_BYPASS_DISABLED",
        message:
          "Preview authentication is disabled in production environments. Please authenticate using registered Supabase administrator credentials or Google OAuth.",
      },
      { status: 403 }
    );
  }

  const previewUser = { ...MOCK_ADMIN_USER };
  const signedToken = createSignedSessionToken(previewUser);

  const response = NextResponse.json(
    {
      success: true,
      isPreview: true,
      user: previewUser,
    },
    { status: 200 }
  );

  response.cookies.set({
    name: PREVIEW_SESSION_COOKIE,
    value: signedToken,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 3600,
    secure: false,
  });

  return response;
}
