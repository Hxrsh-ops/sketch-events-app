import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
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
