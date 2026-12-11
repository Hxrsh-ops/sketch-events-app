import { NextResponse } from "next/server";
import { getAppEnv } from "@/lib/env";
import { SketchRepository } from "@/lib/supabase/repository";
import { generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ number: string }> }
) {
  try {
    const { number } = await params;
    const cleanNumber = (number || "").trim();

    if (!cleanNumber || cleanNumber.length > 128 || /[/\\]/.test(cleanNumber)) {
      return NextResponse.json({ error: "Invalid certificate number format" }, { status: 400 });
    }

    const verified = await SketchRepository.verifyCertificate(cleanNumber);

    if (!verified || !verified.isValid || verified.status !== "issued") {
      return NextResponse.json(
        { error: "Valid issued certificate not found" },
        { status: 404 }
      );
    }

    const baseUrl = getAppEnv().appUrl.replace(/\/+$/, "");
    const verifyUrl = `${baseUrl}/certificates/verify/${encodeURIComponent(
      verified.certificateNumber || cleanNumber
    )}`;

    const pdfBytes = await generateCertificatePdf({
      recipientName: verified.recipientName || "Participant",
      eventTitle: verified.eventTitle || "Official Event",
      certificateNumber: verified.certificateNumber || cleanNumber,
      issuedAt: verified.issuedAt || new Date().toISOString(),
      verifyUrl,
      certificateType: verified.certificateType || "participation",
      awardTitle: verified.awardTitle || null,
    });

    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="certificate-${(verified.certificateNumber || cleanNumber).replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf"`,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[public-certificate-pdf] Generation failed:", error);
    return NextResponse.json(
      { error: "Unable to generate certificate PDF" },
      { status: 500 }
    );
  }
}
