"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, Award } from "lucide-react";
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
    <div className="py-6 sm:py-10">
      <div className="max-w-xl w-full mx-auto space-y-8">
        <div className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white dark:bg-[#181B1E] border border-[#E5E7EA] dark:border-[#30353A] shadow-sm text-[#17191C] dark:text-[#F1F2F3]">
            <Award className="h-7 w-7" />
          </div>
          <span className="block text-[10px] font-mono font-bold tracking-widest text-[#656B73] dark:text-[#9CA3AF] uppercase">
            PUBLIC CREDENTIAL REGISTRY
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17191C] dark:text-[#F1F2F3] tracking-tight">
            Verify Digital Certificate
          </h1>
          <p className="text-xs sm:text-sm text-[#656B73] dark:text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
            Validate the authenticity, recipient status, and issuance record of any official SketchHUB event credential.
          </p>
        </div>

        <div className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#181B1E] p-5 sm:p-8 shadow-sm">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="cert-number"
                className="block text-xs font-bold text-[#17191C] dark:text-[#F1F2F3] uppercase tracking-wider"
              >
                Certificate Identifier
              </label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#656B73] dark:text-[#9CA3AF] pointer-events-none" />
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
                  className="pl-10 pr-3 h-12 text-xs sm:text-sm font-mono rounded-xl border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#131518] text-[#17191C] dark:text-[#F1F2F3] placeholder:text-[#656B73]/70 dark:placeholder:text-[#9CA3AF]/60"
                />
              </div>
              {error && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {error}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="default"
              className="w-full rounded-full gap-2 text-xs font-semibold min-h-[44px] h-11 bg-[#17191C] text-white hover:bg-[#25292F] dark:bg-[#F1F2F3] dark:text-[#111315] dark:hover:bg-white shadow-sm"
            >
              <span>Verify Credential</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t border-[#E5E7EA] dark:border-[#262A2E] text-center">
            <p className="text-[11px] text-[#656B73] dark:text-[#9CA3AF]">
              Looking for event passes? Attendee QR passes are accessible via their individual ticket link.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
