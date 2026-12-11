"use client";

import { Users, CalendarDays, UserCheck, QrCode, FileBadge } from "lucide-react";
import { cn } from "@/lib/utils";
import { PastelTone } from "@/components/theme/memphis-ui";

const ICON_TONE_CLASSES: Record<PastelTone, string> = {
  lavender: "bg-[#EDE9FE] text-[#4C1D95]",
  coral: "bg-[#FEE2E2] text-[#B91C1C]",
  cobalt: "bg-[#DBEAFE] text-[#1E40AF]",
  sunburst: "bg-[#FEF08A] text-[#854D0E]",
  mint: "bg-[#DCFCE7] text-[#166534]",
};

interface KpiCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  badge?: string;
  isFeatured?: boolean;
  progressPercent?: number;
  capacity?: number;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: PastelTone;
  isConnected?: boolean;
  className?: string;
}

export function KpiCard({
  title,
  value,
  subtext,
  badge,
  isFeatured = false,
  progressPercent,
  capacity,
  icon: Icon,
  tone = "lavender",
  isConnected = true,
  className,
}: KpiCardProps) {
  const displayValue = !isConnected ? "—" : value;
  const displayBadge = !isConnected ? "Not connected" : badge;

  return (
    <div
      role="region"
      aria-label={`${title}: ${displayValue}`}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl p-3.5 sm:p-5 transition-colors duration-150 select-none cursor-default border shadow-none",
        isFeatured
          ? "border-[#E5C200] bg-[#FFFDF7] text-[#172033] hover:border-[#D4B200]"
          : "border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:border-[#C9C0AC]",
        className
      )}
    >
      <div>
        {/* Top Header: Icon, Label & Status Pill */}
        <div className="flex items-start justify-between gap-1.5 sm:gap-2">
          <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
            {Icon && (
              <div
                className={cn(
                  "flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl",
                  ICON_TONE_CLASSES[tone]
                )}
              >
                <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] stroke-[2]" />
              </div>
            )}
            <span className="text-[11px] sm:text-xs font-bold leading-snug text-[#5C6475] break-words">
              {title}
            </span>
          </div>
          {displayBadge && (
            <span
              className={cn(
                "hidden sm:inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums shrink-0 whitespace-nowrap",
                isFeatured
                  ? "bg-[#FEF08A] text-[#854D0E]"
                  : !isConnected
                    ? "bg-[#F4EDE0] text-[#5C6475]"
                    : "bg-[#DCFCE7] text-[#166534]"
              )}
            >
              {displayBadge}
            </span>
          )}
        </div>

        {/* Dynamic Statistic */}
        <div className="mt-2.5 sm:mt-3 flex items-baseline gap-1 sm:gap-1.5">
          <span className="text-xl sm:text-[28px] font-black tracking-tight tabular-nums text-[#172033] leading-none">
            {displayValue}
          </span>
          {capacity !== undefined && isConnected && (
            <span className="text-[11px] sm:text-xs font-semibold tabular-nums text-[#5C6475]">
              / {capacity.toLocaleString()}
            </span>
          )}
        </div>
      </div>

      {/* Progress or Contextual Description */}
      {progressPercent !== undefined && isConnected ? (
        <div className="mt-2.5 sm:mt-3.5 space-y-1.5 border-t border-[#E8E1D1] pt-2 sm:pt-2.5">
          <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
            <div
              style={{ width: `${progressPercent}%` }}
              className={cn(
                "h-full rounded-full transition-all duration-300",
                isFeatured ? "bg-[#1769E8]" : "bg-[#22A06B]"
              )}
            />
          </div>
          {subtext && (
            <div className="flex items-start justify-between gap-1.5 text-[10.5px] sm:text-[11px] leading-snug text-[#5C6475] font-medium">
              <span className="break-words">{subtext}</span>
              <span className="tabular-nums font-bold text-[#172033] ml-1.5 shrink-0">
                {progressPercent}%
              </span>
            </div>
          )}
        </div>
      ) : subtext ? (
        <div className="mt-2.5 sm:mt-3 border-t border-[#E8E1D1] pt-2 sm:pt-2.5">
          <span className="block text-[10.5px] sm:text-[11px] font-medium leading-snug text-[#5C6475] break-words">
            {subtext}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export interface DashboardKpiMetrics {
  totalRegistrations?: number;
  totalCapacity?: number;
  checkInConversion?: number;
  activeEventsCount?: number;
  certificatesIssued?: number;
  participantsCount?: number;
  attendanceCount?: number;
  upcomingEventsCount?: number;
  isConnected?: boolean;
}

export function DashboardKpiRow({
  metrics,
  isPreview = false,
}: {
  metrics?: DashboardKpiMetrics;
  isPreview?: boolean;
} = {}) {
  const isConnected = metrics?.isConnected !== false;

  const totalReg = metrics?.totalRegistrations ?? (isPreview ? 1842 : 0);
  const totalCap = metrics?.totalCapacity ?? (isPreview ? 2200 : 0);
  const progressPercent = totalCap > 0 ? Math.min(100, Math.round((totalReg / totalCap) * 100)) : 0;
  const participants = metrics?.participantsCount ?? totalReg;
  const upcomingEvents = metrics?.upcomingEventsCount ?? metrics?.activeEventsCount ?? (isPreview ? 4 : 0);
  const attendance =
    metrics?.attendanceCount ??
    (metrics?.checkInConversion !== undefined
      ? `${metrics.checkInConversion}%`
      : isPreview
        ? "82.4%"
        : "0%");
  const certsIssued = metrics?.certificatesIssued ?? (isPreview ? 620 : 0);

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
      {/* 1. Participants */}
      <KpiCard
        title="Participants"
        value={participants.toLocaleString()}
        subtext="Enrolled students & guests"
        icon={Users}
        tone="lavender"
        badge={isConnected && participants > 0 ? "Roster" : undefined}
        isConnected={isConnected}
      />

      {/* 2. Upcoming Events */}
      <KpiCard
        title="Upcoming Events"
        value={upcomingEvents.toLocaleString()}
        subtext="Active Events schedule"
        icon={CalendarDays}
        tone="coral"
        badge={isConnected && upcomingEvents > 0 ? "Published" : undefined}
        isConnected={isConnected}
      />

      {/* 3. Registrations */}
      <KpiCard
        title="Registrations"
        value={totalReg.toLocaleString()}
        subtext="Total Registrations capacity"
        icon={UserCheck}
        tone="cobalt"
        isFeatured={true}
        progressPercent={isConnected && progressPercent > 0 ? progressPercent : undefined}
        capacity={totalCap}
        isConnected={isConnected}
      />

      {/* 4. Attendance */}
      <KpiCard
        title="Attendance"
        value={typeof attendance === "number" ? attendance.toLocaleString() : attendance}
        subtext="Check-in Conversion rate"
        icon={QrCode}
        tone="sunburst"
        badge={
          isConnected && (typeof attendance === "number" ? attendance > 0 : attendance !== "0%")
            ? "Verified"
            : undefined
        }
        isConnected={isConnected}
      />

      {/* 5. Certificates — spans 2 cols on mobile/tablet 2-col grid so it's never orphaned */}
      <KpiCard
        title="Certificates"
        value={certsIssued.toLocaleString()}
        subtext="Certificates Issued ledger"
        icon={FileBadge}
        tone="mint"
        badge={isConnected && certsIssued > 0 ? "Issued" : undefined}
        isConnected={isConnected}
        className="col-span-2 lg:col-span-2 xl:col-span-1"
      />
    </div>
  );
}
