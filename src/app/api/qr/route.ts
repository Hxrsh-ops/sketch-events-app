import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { verifyQrSignature } from "@/lib/qr/sign-qr-url";

export const runtime = "nodejs";

/**
 * GET /api/qr?d=<payload>&s=<hmac>
 * Public HMAC-signed PNG QR image endpoint for reliable rendering in Gmail,
 * Apple Mail, Outlook, and mobile email clients across Brevo & Resend.
 */
export async function GET(request: NextRequest) {
  const data = request.nextUrl.searchParams.get("d")?.trim() || "";
  const sig = request.nextUrl.searchParams.get("s")?.trim() || "";

  if (!data || data.length > 256 || !verifyQrSignature(data, sig)) {
    return new NextResponse("Invalid QR signature", { status: 400 });
  }

  try {
    const pngBuffer = await QRCode.toBuffer(data, {
      type: "png",
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111315",
        light: "#FFFFFF",
      },
    });

    return new NextResponse(new Uint8Array(pngBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Failed to generate QR", { status: 500 });
  }
}
