import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Download,
  ArrowLeft,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { SketchRepository } from "@/lib/supabase/repository";
import { formatDate } from "@/lib/utils";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";

interface VerifyCertificatePageProps {
  params: Promise<{ number: string }>;
}

export default async function VerifyCertificatePage({ params }: VerifyCertificatePageProps) {
  const { number } = await params;
  const decodedNumber = decodeURIComponent(number || "").trim();

  let cert = null;
  let fetchError: string | null = null;

  try {
    cert = await SketchRepository.verifyCertificate(decodedNumber);
  } catch (err: any) {
    fetchError = err?.message || "Failed to query certificate registry.";
  }

  if (!cert && !fetchError) {
    notFound();
  }

  const isIssued = Boolean(cert && cert.isValid && cert.status === "issued");
  const isRevoked = Boolean(cert && cert.status === "revoked");

  return (
    <div className="py-2 sm:py-6">
      <div className="max-w-2xl w-full mx-auto space-y-5">
        {/* Back Link */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/certificates/verify"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Verify Another Credential</span>
          </Link>

          <span className="text-[10.5px] font-mono font-bold tracking-widest text-[#5C6475] uppercase">
            SKETCH VERIFICATION SERVICE
          </span>
        </div>

        {/* Sunburst Memphis Accent Bar */}
        <section className="relative overflow-hidden rounded-2xl border border-[#E5C200] bg-[#FFD600] px-5 py-4 sm:px-7 sm:py-5 text-[#172033]">
          <MemphisCornerAccent variant="cobalt" className="h-12 w-12" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="space-y-0.5">
              <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#172033]/75">
                Verification Result
              </span>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#172033]">
                {fetchError
                  ? "Verification Service Unavailable"
                  : isIssued
                  ? "Verified Official Credential"
                  : "Certificate Formally Revoked"}
              </h1>
            </div>

            {!fetchError && (
              <div>
                {isIssued ? (
                  <span className="rounded-full bg-[#22A06B] text-[#FFFDF7] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>VALID</span>
                  </span>
                ) : (
                  <span className="rounded-full bg-[#172033] text-[#FFFDF7] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#FFD600]" />
                    <span>REVOKED</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Flat Memphis Verification Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-5 sm:p-8 space-y-6">
          <MemphisCornerAccent variant={isIssued ? "mint" : "coral"} className="h-10 w-10" />

          {fetchError ? (
            <div className="relative z-10 text-center space-y-4 py-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#B91C1C] border border-[#F04438]/30">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-extrabold text-[#172033]">
                  Could Not Reach Registry
                </h2>
                <p className="text-xs text-[#5C6475] max-w-md mx-auto leading-relaxed">
                  We could not reach the credential registry right now. Please try again in a moment.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href={`/certificates/verify/${encodeURIComponent(decodedNumber)}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#172033] px-6 py-2.5 text-xs font-bold text-[#FFFDF7] hover:bg-[#24304A] transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry Verification</span>
                </Link>
              </div>
            </div>
          ) : isIssued && cert ? (
            <div className="relative z-10 space-y-6">
              {/* Recipient & Event Details Box */}
              <div className="rounded-2xl border border-[#E8E1D1] bg-[#FFF9EF] p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-extrabold text-[#5C6475] uppercase tracking-wider">
                      Recipient Name
                    </span>
                    <div className="text-2xl sm:text-3xl font-black text-[#172033] tracking-tight break-words">
                      {cert.recipientName}
                    </div>
                    {(cert.certificateType === "winner" || cert.certificateType === "merit" || cert.awardTitle) && (
                      <div className="pt-1">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF08A] border border-[#E5C200] px-3 py-1 text-[11px] font-extrabold text-[#854D0E]">
                          <Trophy className="h-3.5 w-3.5" />
                          <span>{cert.awardTitle || "Winner Recognition"}</span>
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534] border border-[#22A06B]/30">
                    <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E8E1D1]">
                  <div>
                    <span className="text-[10px] font-extrabold text-[#5C6475] uppercase tracking-wider">
                      Event / Experience
                    </span>
                    <p className="text-sm font-extrabold text-[#172033] mt-0.5">
                      {cert.eventTitle}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-[#5C6475] uppercase tracking-wider">
                      Date of Issuance
                    </span>
                    <p className="text-sm font-bold text-[#172033] mt-0.5">
                      {cert.issuedAt ? formatDate(cert.issuedAt) : "Verified in Record"}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#E8E1D1] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[10px] font-extrabold text-[#5C6475] uppercase tracking-wider">
                    Certificate Identifier
                  </span>
                  <span className="font-mono font-bold text-[#172033] bg-[#FFFDF7] border border-[#DDD6C5] px-2.5 py-1 rounded-lg">
                    {cert.certificateNumber}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <a
                  href={`/api/certificates/verify/${encodeURIComponent(decodedNumber)}/pdf`}
                  download
                  className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] px-6 py-2.5 text-xs sm:text-sm font-bold transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Official Certificate PDF</span>
                </a>
                <Link
                  href="/certificates/verify"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] px-6 py-2.5 text-xs font-bold transition-colors"
                >
                  Lookup Another ID
                </Link>
              </div>

              {/* Cryptographic Integrity Notice */}
              <div className="rounded-xl border border-[#E8E1D1] bg-[#FFF9EF] p-4 text-[11.5px] text-[#5C6475] leading-relaxed">
                <strong className="text-[#172033]">Cryptographic Integrity Notice:</strong> This digital certificate record was issued directly by the SketchHUB Event Platform upon confirmed event attendance. In accordance with platform privacy regulations, no private attendee email addresses or telephone numbers are publicly exposed.
              </div>
            </div>
          ) : isRevoked && cert ? (
            <div className="relative z-10 space-y-6">
              <div className="rounded-2xl border border-[#F04438]/30 bg-[#FEE2E2]/40 p-5 sm:p-6 space-y-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold text-[#991B1B] uppercase tracking-wider">
                    Revocation Notice
                  </span>
                  <div className="text-xl font-black text-[#172033]">
                    {cert.recipientName}
                  </div>
                  <p className="text-xs text-[#5C6475] leading-relaxed">
                    This certificate for <strong className="text-[#172033]">{cert.eventTitle}</strong> was previously recorded but has been formally revoked by administration. It is no longer valid for official credentials.
                  </p>
                </div>

                <div className="pt-3 border-t border-[#F04438]/20 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-[#5C6475]">Certificate ID:</span>
                  <span className="font-bold text-[#172033]">{cert.certificateNumber}</span>
                </div>
              </div>

              <div className="text-center pt-1">
                <Link
                  href="/certificates/verify"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] px-6 py-2.5 text-xs font-bold transition-colors"
                >
                  Return to Verification Search
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
