import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Download,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import { SketchRepository } from "@/lib/supabase/repository";
import { formatDate } from "@/lib/utils";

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
    <div className="py-4 sm:py-6">
      <div className="max-w-2xl w-full mx-auto space-y-6">
        {/* Navigation & Brand */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/certificates/verify"
            className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-xs font-semibold text-[#656B73] dark:text-[#9CA3AF] hover:text-[#17191C] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Verify Another Credential</span>
          </Link>

          <span className="text-[10px] font-mono font-bold tracking-widest text-[#656B73] dark:text-[#9CA3AF] uppercase">
            SKETCH VERIFICATION SERVICE
          </span>
        </div>

        {/* Certificate Verification Card */}
        <div className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#181B1E] p-6 sm:p-10 shadow-sm space-y-8">
          {fetchError ? (
            <div className="text-center space-y-4 py-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-extrabold text-[#17191C] dark:text-[#F1F2F3]">
                  Verification Service Unavailable
                </h1>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
                  We could not reach the credential registry right now. Please try again in a moment.
                </p>
              </div>
              <div className="pt-2">
                <Link
                  href={`/certificates/verify/${encodeURIComponent(decodedNumber)}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] px-6 py-2.5 text-xs font-semibold text-white dark:text-[#111315] hover:bg-[#25292F] dark:hover:bg-white transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry Verification</span>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Header Status Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#E5E7EA] dark:border-[#262A2E]">
                <div className="flex items-center gap-3">
                  {isIssued ? (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 shrink-0">
                      <CheckCircle2 className="h-6 w-6 stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40 shrink-0">
                      <AlertTriangle className="h-6 w-6 stroke-[2.5]" />
                    </div>
                  )}

                  <div>
                    <span className="text-[10px] font-bold tracking-wider uppercase text-[#656B73] dark:text-[#9CA3AF]">
                      VERIFICATION RESULT
                    </span>
                    <h1 className="text-xl font-extrabold text-[#17191C] dark:text-[#F1F2F3] mt-0.5">
                      {isIssued ? "Verified Official Credential" : "Certificate Formally Revoked"}
                    </h1>
                  </div>
                </div>

                <div>
                  {isIssued ? (
                    <span className="rounded-full bg-emerald-600 text-white px-3 py-1 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Valid
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] px-3 py-1 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Revoked
                    </span>
                  )}
                </div>
              </div>

              {/* Body Information */}
              {isIssued && cert ? (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#131518] p-5 sm:p-6 space-y-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#656B73] dark:text-[#9CA3AF] uppercase tracking-wider">
                        RECIPIENT NAME
                      </span>
                      <div className="text-2xl font-black text-[#17191C] dark:text-[#F1F2F3]">
                        {cert.recipientName}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E7EA] dark:border-[#262A2E]">
                      <div>
                        <span className="text-[10px] font-bold text-[#656B73] dark:text-[#9CA3AF] uppercase tracking-wider">
                          EVENT / EXPERIENCE
                        </span>
                        <p className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3] mt-0.5">
                          {cert.eventTitle}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-[#656B73] dark:text-[#9CA3AF] uppercase tracking-wider">
                          DATE OF ISSUANCE
                        </span>
                        <p className="text-sm font-semibold text-[#17191C] dark:text-[#F1F2F3] mt-0.5">
                          {cert.issuedAt ? formatDate(cert.issuedAt) : "Verified in Record"}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E5E7EA] dark:border-[#262A2E] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[10px] font-bold text-[#656B73] dark:text-[#9CA3AF] uppercase tracking-wider">
                        CERTIFICATE IDENTIFIER
                      </span>
                      <span className="font-mono font-bold text-[#17191C] dark:text-[#F1F2F3]">
                        {cert.certificateNumber}
                      </span>
                    </div>
                  </div>

                  {/* Actions: Direct Links without nested <button> */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                    <a
                      href={`/api/certificates/verify/${encodeURIComponent(decodedNumber)}/pdf`}
                      download
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] hover:bg-[#25292F] dark:hover:bg-white px-6 py-2.5 text-xs font-semibold transition-colors shadow-sm"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Official Certificate PDF</span>
                    </a>
                    <Link
                      href="/certificates/verify"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#181B1E] text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] px-6 py-2.5 text-xs font-semibold transition-colors"
                    >
                      Lookup Another ID
                    </Link>
                  </div>

                  <div className="rounded-xl border border-[#E5E7EA] dark:border-[#30353A] p-4 text-[11px] text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                    <strong>Cryptographic Integrity Notice:</strong> This digital certificate record was issued directly by the SketchHUB Event Platform upon confirmed event attendance. In accordance with platform privacy regulations, no private attendee email addresses or telephone numbers are publicly exposed.
                  </div>
                </div>
              ) : isRevoked && cert ? (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/30 dark:bg-amber-950/20 p-6 space-y-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-amber-900/70 dark:text-amber-300/70 uppercase tracking-wider">
                        REVOCATION NOTICE
                      </span>
                      <div className="text-xl font-bold text-[#17191C] dark:text-[#F1F2F3]">
                        {cert.recipientName}
                      </div>
                      <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                        This certificate for <strong>{cert.eventTitle}</strong> was previously recorded but has been formally revoked by administration. It is no longer valid for official credentials.
                      </p>
                    </div>

                    <div className="pt-3 border-t border-amber-200/60 dark:border-amber-900/40 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-[#656B73] dark:text-[#9CA3AF]">Certificate ID:</span>
                      <span className="font-bold text-[#17191C] dark:text-[#F1F2F3]">{cert.certificateNumber}</span>
                    </div>
                  </div>

                  <div className="text-center pt-2">
                    <Link
                      href="/certificates/verify"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#181B1E] text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] px-6 py-2.5 text-xs font-semibold transition-colors"
                    >
                      Return to Verification Search
                    </Link>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
