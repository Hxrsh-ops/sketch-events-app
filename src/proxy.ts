import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Public certificate verification & PDF download endpoints must never redirect to /ops/gateway
  const isPublicRoute = pathname.startsWith("/api/certificates/verify/");
  if (isPublicRoute) {
    return NextResponse.next();
  }

  // Stealth Gate: /login is decommissioned; pass through so (auth)/login/page.tsx returns HTTP 404
  if (pathname === "/login" || pathname.startsWith("/login/")) {
    return NextResponse.next();
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - explicit public asset prefixes (sketch-logo.png, manifest.webmanifest, sw.js, icons/, assets/, fonts/, images/, uploads/)
     */
    "/((?!_next/static|_next/image|favicon.ico|sketch-logo\\.png|manifest\\.webmanifest|sw\\.js|icons/|assets/|fonts/|images/|uploads/).*)",
  ],
};
