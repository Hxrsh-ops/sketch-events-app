"use client";

import { Users, CalendarDays, UserCheck, QrCode, FileBadge } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  badge?: string;
  isFeatured?: boolean;
  progressPercent?: number;
  capacity?: number;
  icon?: React.ComponentType<{ className?: string }>;
  isConnected?: boolean;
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
  isConnected = true,
}: KpiCardProps) {
  const displayValue = !isConnected ? "—" : value;
  const displayBadge = !isConnected ? "Not connected" : badge;

  return (
    <div
      role="region"
      aria-label={`${title}: ${displayValue}`}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl p-5 transition-all duration-150 motion-reduce:transition-none motion-reduce:transform-none select-none cursor-default border",
        isFeatured
          ? "sketch-card-hero border-[#E5C200] bg-[#FFFDF2] text-[#172033] shadow-[0_2px_8px_rgba(23,32,51,0.05)] hover:-translate-y-0.5"
          : "border-[#E6DEC8] bg-white text-[#172033] shadow-[0_1px_2px_rgba(23,32,51,0.04)] hover:-translate-y-0.5 hover:border-[#D4C9AC]"
      )}
    >
      <div>
        {/* Top Header: Label & Icon or Status Badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {Icon && (
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  isFeatured
                    ? "bg-[#FFD600] text-[#172033]"
                    : "bg-[#F5EFE0] text-[#172033]"
                )}
              >
                <Icon className="h-4 w-4 stroke-[2]" />
              </div>
            )}
            <span className="text-xs font-bold text-[#5B6475]">
              {title}
            </span>
          </div>
          {displayBadge && (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums",
                isFeatured
                  ? "bg-[#FEF08A] text-[#854D0E]"
                  : !isConnected
                    ? "bg-[#F5EFE0] text-[#5B6475]"
                    : "bg-[#DCFCE7] text-[#166534]"
              )}
            >
              {displayBadge}
            </span>
          )}
        </div>

        {/* Dynamic Statistic */}
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-2xl sm:text-[28px] font-extrabold tracking-tight tabular-nums text-[#172033]">
            {displayValue}
          </span>
          {capacity !== undefined && isConnected && (
            <span className="text-xs font-medium tabular-nums text-[#5B6475]">
              / {capacity.toLocaleString()} cap
            </span>
          )}
        </div>
      </div>

      {/* Progress or Contextual Description */}
      {progressPercent !== undefined && isConnected ? (
        <div className="mt-3.5 space-y-1.5 border-t border-[#F1ECE0] pt-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1ECE0]">
            <div
              style={{ width: `${progressPercent}%` }}
              className={cn(
                "h-full rounded-full transition-all duration-300",
                isFeatured ? "bg-[#1769E8]" : "bg-[#43A66B]"
              )}
            />
          </div>
          {subtext && (
            <div className="flex items-center justify-between text-[11px] text-[#5B6475] font-medium">
              <span>{subtext}</span>
              <span className="tabular-nums font-bold text-[#172033]">
                {progressPercent}%
              </span>
            </div>
          )}
        </div>
      ) : subtext ? (
        <div className="mt-3 border-t border-[#F1ECE0] pt-2.5">
          <span className="text-[11px] font-medium text-[#5B6475] line-clamp-1">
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
  const attendance = metrics?.attendanceCount ?? (metrics?.checkInConversion !== undefined ? `${metrics.checkInConversion}%` : isPreview ? "82.4%" : "0%");
  const certsIssued = metrics?.certificatesIssued ?? (isPreview ? 620 : 0);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {/* 1. Participants */}
      <KpiCard
        title="Participants"
        value={participants.toLocaleString()}
        subtext="Enrolled students & guests"
        icon={Users}
        badge={isConnected && participants > 0 ? "Roster" : undefined}
        isConnected={isConnected}
      />

      {/* 2. Upcoming Events */}
      <KpiCard
        title="Upcoming Events"
        value={upcomingEvents.toLocaleString()}
        subtext="Active Events schedule"
        icon={CalendarDays}
        badge={isConnected && upcomingEvents > 0 ? "Published" : undefined}
        isConnected={isConnected}
      />

      {/* 3. Registrations (with compatibility for Total Registrations & isFeatured) */}
      <KpiCard
        title="Registrations"
        value={totalReg.toLocaleString()}
        subtext="Total Registrations capacity"
        icon={UserCheck}
        isFeatured={true}
        progressPercent={isConnected && progressPercent > 0 ? progressPercent : undefined}
        capacity={totalCap}
        isConnected={isConnected}
      />

      {/* 4. Attendance (with compatibility for Check-in Conversion) */}
      <KpiCard
        title="Attendance"
        value={typeof attendance === "number" ? attendance.toLocaleString() : attendance}
        subtext="Check-in Conversion rate"
        icon={QrCode}
        badge={isConnected && (typeof attendance === "number" ? attendance > 0 : attendance !== "0%") ? "Verified" : undefined}
        isConnected={isConnected}
      />

      {/* 5. Certificates (with compatibility for Certificates Issued) */}
      <KpiCard
        title="Certificates"
        value={certsIssued.toLocaleString()}
        subtext="Certificates Issued ledger"
        icon={FileBadge}
        badge={isConnected && certsIssued > 0 ? "Issued" : undefined}
        isConnected={isConnected}
      />
    </div>
  );
}
