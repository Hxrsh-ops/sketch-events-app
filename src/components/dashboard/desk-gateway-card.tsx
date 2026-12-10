"use client";

import Link from "next/link";
import { QrCode, ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";
import { cn } from "@/lib/utils";

export function DeskGatewayCard() {
  return (
    <div className="relative overflow-hidden flex h-full flex-col justify-between rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-5 shadow-none">
      <MemphisCornerAccent variant="blue" />
      <div className="relative z-10">
        <div className="flex items-center justify-between pr-8">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 stroke-[2] text-[#172033]" />
            <h3 className="text-sm font-extrabold text-[#172033]">
              Attendance &amp; Desk Control
            </h3>
          </div>
          <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#166534]">
            Scanner Ready
          </span>
        </div>

        <p className="mt-2 text-xs font-medium text-[#5C6475] leading-relaxed">
          Verify participant event passes via high-speed camera QR scan or search registrations by ID or email.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
          <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5">
            <span className="text-[10px] font-semibold text-[#5C6475]">Scan Verification</span>
            <p className="mt-0.5 text-xs font-bold text-[#172033]">Camera &amp; Manual</p>
          </div>
          <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5">
            <span className="text-[10px] font-semibold text-[#5C6475]">Desk Access</span>
            <p className="mt-0.5 text-xs font-bold text-[#172033]">Staff Passcode OK</p>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-4 pt-2">
        <Link
          href="/attendance"
          className={cn(
            buttonVariants({ variant: "default" }),
            "w-full h-9 rounded-xl text-xs font-bold bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] shadow-none gap-2"
          )}
        >
          <QrCode className="h-3.5 w-3.5 stroke-[2] text-[#FFFDF7]" />
          <span>Launch Check-in Terminal</span>
          <ArrowRight className="h-3.5 w-3.5 stroke-[2] text-[#FFFDF7]" />
        </Link>
      </div>
    </div>
  );
}
