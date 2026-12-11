import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getAppEnv } from "@/lib/env";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import { sanitizeInternalRedirect } from "@/lib/auth/redirect";
import { verifySignedSessionToken } from "@/lib/auth/temporary-admin";
import { isValidUuid } from "@/lib/validations/identifiers";

function getSafeAdminPostAuthRedirect(rawRedirect: string | null): string {
  const sanitized = sanitizeInternalRedirect(rawRedirect, "/");
  return sanitized === "/ops/gateway" || sanitized.startsWith("/ops/gateway?")
    ? "/"
    : sanitized;
}

/**
 * Normalizes request pathname to defeat percent-encoding and dot-segment traversal bypasses.
 */
function normalizeMiddlewarePathname(rawPathname: string): string {
  let decoded = rawPathname;
  try {
    decoded = decodeURIComponent(rawPathname);
    if (/%[0-9a-f]{2}/i.test(decoded)) {
      decoded = decodeURIComponent(decoded);
    }
  } catch {
    decoded = rawPathname;
  }

  try {
    return new URL(decoded.replace(/\\/g, "/"), "http://localhost").pathname;
  } catch {
    return rawPathname;
  }
}

function isPublicPathname(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/api/health" ||
    pathname === "/api/qr" ||
    pathname === "/explore" ||
    pathname.startsWith("/explore/") ||
    pathname.startsWith("/e/") ||
    pathname.startsWith("/tickets/") ||
    pathname === "/certificates/verify" ||
    pathname.startsWith("/certificates/verify/") ||
    pathname === "/api/certificates/verify" ||
    pathname.startsWith("/api/certificates/verify/") ||
    pathname === "/verify" ||
    pathname.startsWith("/verify/") ||
    pathname === "/api/public" ||
    pathname.startsWith("/api/public/") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/sketch-logo.png" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/uploads/")
  );
}

function applyProtectedHeaders(response: NextResponse): NextResponse {
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

export async function updateSession(request: NextRequest) {
  const pathname = normalizeMiddlewarePathname(request.nextUrl.pathname);

  // Health and cron endpoints do not rely on browser session cookies.
  if (pathname === "/api/health" || pathname.startsWith("/api/cron/")) {
    return NextResponse.next();
  }

  const isLoginPage = pathname === "/ops/gateway";
  const isPublicRoute = isPublicPathname(pathname);
  const env = getAppEnv();

  // ----------------------------------------------------------------------------
  // 1. PREVIEW MODE INTERCEPTION
  // ----------------------------------------------------------------------------
  if (env.mode === "preview" || !env.supabaseUrl || !env.supabaseAnonKey) {
    const previewCookie = request.cookies.get(PREVIEW_SESSION_COOKIE);
    const hasPreviewSession = Boolean(
      previewCookie?.value && verifySignedSessionToken(previewCookie.value)
    );

    // Public root landing experience for unauthenticated visitors
    if (!hasPreviewSession && pathname === "/") {
      return NextResponse.rewrite(new URL("/explore", request.url));
    }

    // If unauthenticated public attendee accesses /events/[slug] (not /events, /events/new, or UUID admin deep-link), redirect to /e/[slug]
    const eventsMatch = pathname.match(/^\/events\/([^/]+)$/);
    if (
      !hasPreviewSession &&
      eventsMatch &&
      eventsMatch[1] !== "new" &&
      !isValidUuid(eventsMatch[1]) &&
      /^[a-z0-9-]+$/i.test(eventsMatch[1])
    ) {
      const publicUrl = request.nextUrl.clone();
      publicUrl.pathname = `/e/${eventsMatch[1]}`;
      return NextResponse.redirect(publicUrl);
    }

    // Unauthenticated API calls to protected endpoints return 401 JSON
    if (!hasPreviewSession && !isPublicRoute && pathname.startsWith("/api/")) {
      return applyProtectedHeaders(
        NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
      );
    }

    // If unauthenticated in preview and trying to access an admin route, redirect to login
    if (!hasPreviewSession && !isLoginPage && !isPublicRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/ops/gateway";
      loginUrl.searchParams.set("redirect", pathname);
      return applyProtectedHeaders(NextResponse.redirect(loginUrl));
    }

    // If already authenticated in preview and visiting login page without errors, redirect to dashboard
    const hasErrorParam =
      request.nextUrl.searchParams.has("error") ||
      request.nextUrl.searchParams.has("details") ||
      request.nextUrl.searchParams.has("signed_out");

    if (hasPreviewSession && isLoginPage && !hasErrorParam) {
      const redirectParam = getSafeAdminPostAuthRedirect(request.nextUrl.searchParams.get("redirect"));
      const dashUrl = new URL(redirectParam, request.url);
      return applyProtectedHeaders(NextResponse.redirect(dashUrl));
    }

    const response = NextResponse.next();
    if (!isPublicRoute) {
      applyProtectedHeaders(response);
    }
    return response;
  }

  // ----------------------------------------------------------------------------
  // 2. PRODUCTION MODE (SUPABASE AUTH) INTERCEPTION
  // ----------------------------------------------------------------------------
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Safely re-validate the auth token cryptographically on server
  let user: any = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user) {
      user = data.user;
    }
  } catch (authErr) {
    console.warn("[Middleware] Supabase auth.getUser() connectivity failure:", authErr);
  }

  // Public root landing experience for unauthenticated visitors
  if (!user && pathname === "/") {
    return NextResponse.rewrite(new URL("/explore", request.url));
  }

  // If unauthenticated public attendee accesses /events/[slug] (not /events, /events/new, or UUID admin deep-link), redirect to /e/[slug]
  const prodEventsMatch = pathname.match(/^\/events\/([^/]+)$/);
  if (
    !user &&
    prodEventsMatch &&
    prodEventsMatch[1] !== "new" &&
    !isValidUuid(prodEventsMatch[1]) &&
    /^[a-z0-9-]+$/i.test(prodEventsMatch[1])
  ) {
    const publicUrl = request.nextUrl.clone();
    publicUrl.pathname = `/e/${prodEventsMatch[1]}`;
    return NextResponse.redirect(publicUrl);
  }

  // Unauthenticated API calls to protected endpoints return 401 JSON
  if (!user && !isPublicRoute && pathname.startsWith("/api/")) {
    return applyProtectedHeaders(
      NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 })
    );
  }

  // If unauthenticated in production and accessing admin route, redirect to login
  if (!user && !isLoginPage && !isPublicRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/ops/gateway";
    loginUrl.searchParams.set("redirect", pathname);
    return applyProtectedHeaders(NextResponse.redirect(loginUrl));
  }

  // If already authenticated and visiting login page without errors:
  const hasErrorParam =
    request.nextUrl.searchParams.has("error") ||
    request.nextUrl.searchParams.has("details") ||
    request.nextUrl.searchParams.has("signed_out");

  if (user && isLoginPage && !hasErrorParam) {
    try {
      const { data: profile } = await (supabase as any)
        .from("admin_profiles")
        .select("id, role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile && profile.role) {
        const redirectParam = getSafeAdminPostAuthRedirect(request.nextUrl.searchParams.get("redirect"));
        const dashUrl = new URL(redirectParam, request.url);
        return applyProtectedHeaders(NextResponse.redirect(dashUrl));
      }
    } catch {
      // If error or not an admin, stay on /ops/gateway
    }
  }

  // For protected admin routes & ops gateway, add no-store cache controls and no-index
  if (!isPublicRoute) {
    applyProtectedHeaders(response);
  }

  return response;
}
