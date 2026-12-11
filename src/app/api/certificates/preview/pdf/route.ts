import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { getAppEnv } from "@/lib/env";
import { generateCertificatePdf } from "@/lib/pdf/pass-and-cert-pdf";
import { CertificatePdfPreviewRequestSchema } from "@/lib/validations/certificate-schemas";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const session = await verifyAdminSession();

    if (!session.isAuthenticated || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const canExport =
      hasPermission(session.user.role, "certificates:issue") ||
      hasPermission(session.user.role, "events:edit");

    if (!canExport) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = CertificatePdfPreviewRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue
            ? `Invalid certificate preview payload (${firstIssue.path.join(".") || "root"}: ${firstIssue.message})`
            : "Invalid certificate preview payload",
        },
        { status: 400 }
      );
    }

    const { design, certificate } = parsed.data;
    const baseUrl = getAppEnv().appUrl;
    const verifyUrl = `${baseUrl.replace(/\/+$/, "")}/certificates/verify/${encodeURIComponent(
      certificate.certificateNumber
    )}`;

    const pdfBytes = await generateCertificatePdf({
      recipientName: certificate.recipientName,
      eventTitle: certificate.eventTitle,
      certificateNumber: certificate.certificateNumber,
      issuedAt: certificate.issuedAt || certificate.eventDate || new Date().toISOString(),
      verifyUrl,
      certificateType: certificate.certificateType || "participation",
      awardTitle: certificate.awardTitle ?? null,
      design,
    });

    const safeFilename =
      certificate.recipientName
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-|-$/g, "") || "template";

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="certificate-${safeFilename}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[POST /api/certificates/preview/pdf] Failed:", err);
    return NextResponse.json(
      { error: "Failed to generate preview certificate PDF" },
      { status: 500 }
    );
  }
}
