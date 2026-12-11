"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, Award, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";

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
    <div className="py-2 sm:py-6">
      <div className="max-w-xl w-full mx-auto space-y-6">
        {/* Sunburst Memphis Hero Card */}
        <section className="relative overflow-hidden rounded-2xl border border-[#E5C200] bg-[#FFD600] p-5 sm:p-7 text-[#172033]">
          <MemphisCornerAccent variant="cobalt" className="h-14 w-14" />
          <div className="relative z-10 space-y-2.5 pr-8">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#172033] text-[#FFFDF7] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider">
              <Award className="h-3.5 w-3.5 text-[#FFD600]" />
              <span>Public Credential Registry</span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#172033] leading-tight">
                Verify Digital Certificate
              </h1>
              <span className="h-1.5 w-8 rounded-full bg-[#F04438] shrink-0" aria-hidden="true" />
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#172033]/85 leading-relaxed max-w-md">
              Validate the authenticity, recipient status, and issuance record of any official SketchHUB event credential.
            </p>
          </div>
        </section>

        {/* Flat Memphis Verification Search Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-5 sm:p-7 space-y-5">
          <MemphisCornerAccent variant="coral" className="h-10 w-10" />

          <form onSubmit={handleSubmit} noValidate className="relative z-10 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cert-number"
                className="block text-[11px] font-extrabold text-[#172033] uppercase tracking-wider"
              >
                Certificate Identifier
              </label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475] pointer-events-none" />
                <Input
                  id="cert-number"
                  type="text"
                  placeholder="e.g. SKETCH-CERT-2026-4821"
                  value={certInput}
                  aria-invalid={Boolean(error)}
                  onChange={(e) => {
                    setCertInput(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-describedby={error ? "cert-number-error" : undefined}
                  className="pl-10 pr-3 h-12 text-xs sm:text-sm font-mono rounded-xl border-[#DDD6C5] bg-[#FFF9EF] text-[#172033] placeholder:text-[#7A8394] focus:border-[#1769E8] focus:ring-2 focus:ring-[#1769E8]/20"
                />
              </div>
              {error && (
                <p id="cert-number-error" role="alert" className="text-xs text-[#B91C1C] font-semibold">
                  {error}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="default"
              className="w-full rounded-full gap-2 text-xs sm:text-sm font-bold min-h-[44px] h-11 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] shadow-none"
            >
              <span>Verify Credential</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="relative z-10 pt-5 border-t border-[#E8E1D1] flex items-start gap-2.5 text-[11.5px] text-[#5C6475]">
            <ShieldCheck className="h-4 w-4 text-[#22A06B] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Looking for event passes? Attendee QR passes are accessible via their individual ticket link sent by email.
            </p>
          </div>
        </div>

        <div className="text-center">
          <Link
            href="/explore"
            className="inline-flex min-h-[44px] items-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#656B73] dark:text-[#9CA3AF] hover:text-[#17191C] dark:hover:text-white transition-colors"
          >
            &larr; Browse Public Events
          </Link>
        </div>
      </div>
    </div>
  );
}
