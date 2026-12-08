import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth/session";
import { SketchRepository } from "@/lib/supabase/repository";

export async function GET() {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isPreview = SketchRepository.isPreview();
  try {
    const count = await SketchRepository.getEventCount();
    return NextResponse.json({ count, isPreview, success: true });
  } catch (error) {
    console.error("[api/events/count] Failed to count events:", error);
    return NextResponse.json(
      { count: null, isPreview, error: "Failed to count events" },
      { status: 500 }
    );
  }
}
