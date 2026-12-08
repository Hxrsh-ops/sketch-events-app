"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Search, ArrowRight, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CertificateVerifySearchPage() {
  const router = useRouter();
  const [certInput, setCertInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = certInput.trim();
    if (!clean) {
      setError("Please enter a valid certificate number.");
      return;
    }
    setError(null);
    router.push(`/certificates/verify/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="py-6 sm:py-10 px-2 sm:px-4">
      <div className="max-w-xl w-full mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white dark:bg-[#181B20] border-2 border-ink dark:border-[#E2B857]/40 shadow-xs text-[#17191C] dark:text-[#F4EFE6]">
            <Award className="h-7 w-7" />
          </div>
          <span className="text-[10px] font-mono font-bold tracking-widest text-[#656B73] dark:text-[#A39B8D] uppercase">
            PUBLIC CREDENTIAL REGISTRY
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17191C] dark:text-[#F4EFE6] tracking-tight">
            Verify Digital Certificate
          </h1>
          <p className="text-xs sm:text-sm text-[#656B73] dark:text-[#C5BEB2] max-w-md mx-auto leading-relaxed">
            Validate the authenticity, recipient status, and issuance record of any official SketchHUB event credential.
          </p>
        </div>

        <div className="rounded-[24px] border-2 border-ink dark:border-[#E2B857]/35 bg-white dark:bg-[#181B20] p-6 sm:p-8 shadow-sm space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cert-number"
                className="text-xs font-bold text-[#17191C] dark:text-[#F4EFE6] uppercase tracking-wider"
              >
                Certificate Identifier
              </label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#656B73] dark:text-[#9CA3AF]" />
                <Input
                  id="cert-number"
                  type="text"
                  placeholder="e.g. SKETCH-CERT-2026-4821"
                  value={certInput}
                  onChange={(e) => {
                    setCertInput(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "cert-number-error" : undefined}
                  className="pl-10 h-12 text-sm font-mono rounded-xl border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#131518]"
                />
              </div>
              {error && (
                <p id="cert-number-error" role="alert" className="text-xs text-red-600 dark:text-rose-400 font-medium">
                  {error}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="default"
              className="w-full rounded-full gap-2 text-xs font-semibold h-11 bg-[#17191C] dark:bg-[#F4EFE6] text-white dark:text-[#111315] hover:bg-[#25292F] dark:hover:bg-white shadow-sm"
            >
              <span>Verify Credential</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="pt-6 border-t border-[#F0F1F2] dark:border-[#262A2E] text-center">
            <p className="text-[11px] text-[#656B73] dark:text-[#A39B8D]">
              Looking for event passes? Attendee QR tickets rotate live on their individual ticket link.
            </p>
          </div>
        </div>

        <div className="text-center">
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#656B73] dark:text-[#C5BEB2] hover:text-[#17191C] dark:hover:text-white transition-colors"
          >
            &larr; Browse Public Events
          </Link>
        </div>
      </div>
    </div>
  );
}
