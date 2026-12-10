import { NextRequest, NextResponse } from "next/server";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/session";

export async function POST(request?: NextRequest) {
  const response = NextResponse.json({ success: true, message: "Logged out successfully" });
  const forwardedProto = request?.headers?.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isHttps = request
    ? request.nextUrl?.protocol === "https:" || forwardedProto === "https"
    : process.env.NODE_ENV === "production";

  // Clear preview session cookie explicitly with matching secure attributes
  response.cookies.set({
    name: PREVIEW_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });

  return response;
}
