import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { getAppEnv } from "@/lib/env";
import { SketchRepository } from "@/lib/supabase/repository";
import { generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";
import { CertificatePdfDesignOverrideSchema } from "@/lib/validations/certificate-schemas";
import type { CertificateDesignData } from "@/types/certificate-template";

export const runtime = "nodejs";

async function handleCertificatePdfRequest(
  id: string,
  design?: CertificateDesignData
) {
  const session = await verifyAdminSession();

  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasPermission(session.user.role, "certificates:issue")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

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
    design,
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
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    return await handleCertificatePdfRequest(id);
  } catch (err) {
    console.error("[GET /api/certificates/[id]/pdf] Failed:", err);
    return NextResponse.json(
      { error: "Failed to generate certificate PDF" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let design: CertificateDesignData | undefined;

    const rawText = await request.text();
    if (rawText.trim()) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawText);
      } catch {
        return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
      }

      const validated = CertificatePdfDesignOverrideSchema.safeParse(parsedJson);
      if (!validated.success) {
        const firstIssue = validated.error.issues[0];
        return NextResponse.json(
          {
            error: firstIssue
              ? `Invalid certificate design (${firstIssue.path.join(".") || "root"}: ${firstIssue.message})`
              : "Invalid certificate design",
          },
          { status: 400 }
        );
      }
      design = validated.data.design;
    }

    return await handleCertificatePdfRequest(id, design);
  } catch (err) {
    console.error("[POST /api/certificates/[id]/pdf] Failed:", err);
    return NextResponse.json(
      { error: "Failed to generate certificate PDF" },
      { status: 500 }
    );
  }
}
