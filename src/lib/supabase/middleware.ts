import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getAppEnv } from "@/lib/env";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/constants";
import { sanitizeInternalRedirect } from "@/lib/auth/redirect";

const STATIC_ASSET_EXT_REGEX =
  /\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|woff2?|ttf|map|txt|xml|webmanifest)$/i;

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Health and cron endpoints do not rely on browser session cookies.
  if (pathname === "/api/health" || pathname.startsWith("/api/cron/")) {
    return NextResponse.next();
  }

  const isLoginPage = pathname === "/ops/gateway";
  const isPublicRoute =
    pathname === "/api/health" ||
    pathname === "/api/qr" ||
    pathname.startsWith("/e/") ||
    pathname.startsWith("/tickets/") ||
    pathname.startsWith("/certificates/verify") ||
    pathname.startsWith("/verify") ||
    pathname.startsWith("/api/public") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/cron/") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    pathname.startsWith("/sketch-logo.png") ||
    pathname.startsWith("/assets/") ||
    STATIC_ASSET_EXT_REGEX.test(pathname);

  const env = getAppEnv();

  // ----------------------------------------------------------------------------
  // 1. PREVIEW MODE INTERCEPTION
  // ----------------------------------------------------------------------------
  if (env.mode === "preview" || !env.supabaseUrl || !env.supabaseAnonKey) {
    const previewCookie = request.cookies.get(PREVIEW_SESSION_COOKIE);
    const hasPreviewSession = Boolean(previewCookie && previewCookie.value);

    // If unauthenticated public attendee accesses /events/[slug] (not /events or /events/new), redirect to public event page /e/[slug]
    const eventsMatch = pathname.match(/^\/events\/([^/]+)$/);
    if (!hasPreviewSession && eventsMatch && eventsMatch[1] !== "new") {
      const publicUrl = request.nextUrl.clone();
      publicUrl.pathname = `/e/${eventsMatch[1]}`;
      return NextResponse.redirect(publicUrl);
    }

    // If unauthenticated in preview and trying to access an admin route, redirect to login
    if (!hasPreviewSession && !isLoginPage && !isPublicRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/ops/gateway";
      loginUrl.searchParams.set("redirect", pathname);
      const redirectResponse = NextResponse.redirect(loginUrl);
      redirectResponse.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
      redirectResponse.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      return redirectResponse;
    }

    // If already authenticated in preview and visiting login page without errors, redirect to dashboard
    const hasErrorParam =
      request.nextUrl.searchParams.has("error") ||
      request.nextUrl.searchParams.has("details") ||
      request.nextUrl.searchParams.has("signed_out");

    if (hasPreviewSession && isLoginPage && !hasErrorParam) {
      const redirectParam = sanitizeInternalRedirect(request.nextUrl.searchParams.get("redirect"));
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = redirectParam;
      dashUrl.searchParams.delete("redirect");
      return NextResponse.redirect(dashUrl);
    }

    const response = NextResponse.next();
    if (!isPublicRoute) {
      // Sensitive admin & ops gateway pages must never be indexed or cached by browser history / bfcache
      response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      response.headers.set("Pragma", "no-cache");
      response.headers.set("Expires", "0");
      response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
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

  // If unauthenticated public attendee accesses /events/[slug] (not /events or /events/new), redirect to public event page /e/[slug]
  const prodEventsMatch = pathname.match(/^\/events\/([^/]+)$/);
  if (!user && prodEventsMatch && prodEventsMatch[1] !== "new") {
    const publicUrl = request.nextUrl.clone();
    publicUrl.pathname = `/e/${prodEventsMatch[1]}`;
    return NextResponse.redirect(publicUrl);
  }

  // If unauthenticated in production and accessing admin route, redirect to login
  if (!user && !isLoginPage && !isPublicRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/ops/gateway";
    loginUrl.searchParams.set("redirect", pathname);
    const redirectResponse = NextResponse.redirect(loginUrl);
    redirectResponse.headers.set("Cache-Control", "no-store, max-age=0, must-revalidate");
    redirectResponse.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return redirectResponse;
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
        const redirectParam = sanitizeInternalRedirect(request.nextUrl.searchParams.get("redirect"));
        const dashUrl = request.nextUrl.clone();
        dashUrl.pathname = redirectParam;
        dashUrl.searchParams.delete("redirect");
        return NextResponse.redirect(dashUrl);
      }
    } catch {
      // If error or not an admin, stay on /login
    }
  }

  // For protected admin routes & ops gateway, add no-store cache controls and no-index
  if (!isPublicRoute) {
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return response;
}
