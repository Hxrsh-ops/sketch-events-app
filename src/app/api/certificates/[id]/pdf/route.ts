import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { getAppEnv } from "@/lib/env";
import { SketchRepository } from "@/lib/supabase/repository";
import { generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!hasPermission(session.user.role, "certificates:issue")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    if (!id || id.length > 128 || /[/\\]/.test(id)) {
      return NextResponse.json({ error: "Invalid certificate ID" }, { status: 400 });
    }

    const certificates = await SketchRepository.listCertificates();
    const certificate = certificates.find((item) => item.id === id);

    if (!certificate || certificate.status !== "issued") {
      return NextResponse.json(
        { error: "Issued certificate not found" },
        { status: 404 }
      );
    }

    const baseUrl = getAppEnv().appUrl;
    const verifyUrl = `${baseUrl.replace(/\/+$/, "")}/certificates/verify/${encodeURIComponent(
      certificate.certificateNumber
    )}`;

    const pdfBytes = await generateCertificatePdf({
      recipientName: certificate.recipientName,
      eventTitle: certificate.eventTitle,
      certificateNumber: certificate.certificateNumber,
      issuedAt: certificate.issuedAt,
      verifyUrl,
      certificateType: certificate.certificateType || "participation",
      awardTitle: certificate.awardTitle || null,
    });

    const safeFilename = certificate.certificateNumber.replace(/[^a-zA-Z0-9._-]/g, "");

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="certificate-${safeFilename}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/certificates/[id]/pdf] Failed:", err);
    return NextResponse.json(
      { error: "Failed to generate certificate PDF" },
      { status: 500 }
    );
  }
}
