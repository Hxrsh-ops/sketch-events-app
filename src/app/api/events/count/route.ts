import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { SketchRepository } from "@/lib/supabase/repository";

export async function GET(request?: NextRequest) {
  const isPreview = SketchRepository.isPreview();
  const headers = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
  };

  try {
    const session = await verifyAdminSession();
    if (!session.isAuthenticated) {
      return NextResponse.json(
        { count: null, isPreview, success: false, error: "Unauthorized" },
        { status: 401, headers }
      );
    }

    if (!session.isAdmin || !session.user || !hasPermission(session.user.role, "events:view")) {
      return NextResponse.json(
        { count: null, isPreview, success: false, error: "Forbidden" },
        { status: 403, headers }
      );
    }

    const includeRequested =
      request?.nextUrl?.searchParams?.get("includeNonPublic") === "true";
    const includeDraftAndArchived =
      includeRequested && hasPermission(session.user.role, "events:edit");

    const count = await SketchRepository.getEventCount({ includeDraftAndArchived });
    return NextResponse.json({ count, isPreview, success: true }, { status: 200, headers });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[GET /api/events/count] Failed to count events:", { message });
    return NextResponse.json(
      { count: null, isPreview, success: false, error: "Failed to count events" },
      { status: 500, headers }
    );
  }
}
