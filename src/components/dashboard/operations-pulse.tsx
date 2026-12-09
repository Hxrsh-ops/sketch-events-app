import Link from "next/link";
import {
  Activity,
  QrCode,
  FileBadge,
  Sliders,
  ArrowUpRight,
  CalendarDays,
  Ticket,
} from "lucide-react";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";

export interface OperationsPulseProps {
  activeEventsCount: number;
  draftEventsCount: number;
  totalRegistrations: number;
  checkedInCount: number;
  checkInRate: number;
  certificatesIssued: number;
  isConnected?: boolean;
}

export function OperationsPulse({
  activeEventsCount,
  draftEventsCount,
  totalRegistrations,
  checkedInCount,
  checkInRate,
  certificatesIssued,
  isConnected = true,
}: OperationsPulseProps) {
  const safeRate = Math.max(0, Math.min(100, Math.round(checkInRate)));
  const unscannedPasses = Math.max(0, totalRegistrations - checkedInCount);
  const certsAwaiting = Math.max(0, checkedInCount - certificatesIssued);

  const readinessLabel = !isConnected
    ? "Offline"
    : activeEventsCount > 0
      ? "Live Ops"
      : draftEventsCount > 0
        ? "Prep Mode"
        : "Standby";

  return (
    <div className="relative overflow-hidden flex h-full flex-col justify-between rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-5 shadow-none">
      <MemphisCornerAccent variant="coral" className="h-10 w-10 sm:h-11 sm:w-11" />

      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pr-8">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="h-4 w-4 stroke-[2.2] text-[#F04438] shrink-0" />
            <h3 className="text-sm font-extrabold text-[#172033] truncate">
              Operations Pulse &amp; Readiness
            </h3>
          </div>
          <span className="rounded-full bg-[#FFD600] border border-[#E5C200] px-2.5 py-0.5 text-[10px] font-bold text-[#172033] shrink-0">
            {readinessLabel}
          </span>
        </div>

        {/* Live Check-In Rate Bar */}
        <div className="mt-4 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#172033]">Total Check-In Rate</span>
            <span className="font-black text-[#172033] tabular-nums">
              {isConnected ? `${safeRate}%` : "—"}
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
            <div
              className="h-full rounded-full bg-[#22A06B] transition-all duration-500"
              style={{ width: `${isConnected ? safeRate : 0}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-[#5C6475]">
            <span className="tabular-nums">
              {isConnected
                ? `${checkedInCount.toLocaleString()} checked in`
                : "Database unavailable"}
            </span>
            <span className="tabular-nums">
              {isConnected ? `${totalRegistrations.toLocaleString()} total passes` : "—"}
            </span>
          </div>
        </div>

        {/* Compact Live Readiness Grid */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6475]">
              <CalendarDays className="h-3 w-3 text-[#1769E8] shrink-0" />
              <span className="truncate">Active</span>
            </div>
            <p className="mt-1 text-lg font-black text-[#172033] tabular-nums leading-none">
              {isConnected ? activeEventsCount.toLocaleString() : "—"}
            </p>
            <p className="mt-1 text-[10px] font-medium text-[#5C6475] truncate">
              {draftEventsCount > 0 ? `${draftEventsCount} in draft` : "Live events"}
            </p>
          </div>

          <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6475]">
              <Ticket className="h-3 w-3 text-[#F04438] shrink-0" />
              <span className="truncate">Unscanned</span>
            </div>
            <p className="mt-1 text-lg font-black text-[#172033] tabular-nums leading-none">
              {isConnected ? unscannedPasses.toLocaleString() : "—"}
            </p>
            <p className="mt-1 text-[10px] font-medium text-[#5C6475] truncate">
              Passes left
            </p>
          </div>

          <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#5C6475]">
              <FileBadge className="h-3 w-3 text-[#22A06B] shrink-0" />
              <span className="truncate">Certs</span>
            </div>
            <p className="mt-1 text-lg font-black text-[#172033] tabular-nums leading-none">
              {isConnected ? certificatesIssued.toLocaleString() : "—"}
            </p>
            <p className="mt-1 text-[10px] font-medium text-[#5C6475] truncate tabular-nums">
              {isConnected ? `${certsAwaiting.toLocaleString()} awaiting` : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* 1-Click Jump Links */}
      <div className="relative z-10 mt-4 border-t border-[#E8E1D1] pt-3 grid grid-cols-3 gap-2">
        <Link
          href="/attendance"
          className="group flex items-center justify-center gap-1 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-2 py-2 text-[11px] font-bold text-[#172033] hover:bg-[#FFD600] hover:border-[#E5C200] transition-colors"
        >
          <QrCode className="h-3.5 w-3.5 stroke-[2] shrink-0" />
          <span className="truncate">Check-In</span>
          <ArrowUpRight className="h-3 w-3 stroke-[2] text-[#5C6475] group-hover:text-[#172033] shrink-0 hidden sm:inline" />
        </Link>
        <Link
          href="/certificates"
          className="group flex items-center justify-center gap-1 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-2 py-2 text-[11px] font-bold text-[#172033] hover:bg-[#FFD600] hover:border-[#E5C200] transition-colors"
        >
          <FileBadge className="h-3.5 w-3.5 stroke-[2] shrink-0" />
          <span className="truncate">Certs</span>
          <ArrowUpRight className="h-3 w-3 stroke-[2] text-[#5C6475] group-hover:text-[#172033] shrink-0 hidden sm:inline" />
        </Link>
        <Link
          href="/studio"
          className="group flex items-center justify-center gap-1 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-2 py-2 text-[11px] font-bold text-[#172033] hover:bg-[#FFD600] hover:border-[#E5C200] transition-colors"
        >
          <Sliders className="h-3.5 w-3.5 stroke-[2] shrink-0" />
          <span className="truncate">Studio</span>
          <ArrowUpRight className="h-3 w-3 stroke-[2] text-[#5C6475] group-hover:text-[#172033] shrink-0 hidden sm:inline" />
        </Link>
      </div>
    </div>
  );
}
