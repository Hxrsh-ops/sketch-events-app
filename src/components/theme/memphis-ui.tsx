"use client";

import React from "react";
import { cn } from "@/lib/utils";

/**
 * Locked Petal Pop × Memphis Design System Components
 * Palette:
 * - Sunburst: #FFD600
 * - Coral:    #F04438
 * - Cobalt:   #1769E8
 * - Ivory:    #FFF9EF
 * - Ink:      #172033
 * - Success:  #43A66B
 */

interface ModuleHeroBannerProps {
  title: string;
  description?: string;
  kicker?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function ModuleHeroBanner({
  title,
  description,
  kicker,
  badge,
  action,
  className,
}: ModuleHeroBannerProps) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl bg-[#FFD600] border border-[#E5C200] px-6 py-5 sm:px-8 sm:py-6 text-[#172033] shadow-[0_2px_10px_rgba(23,32,51,0.05)]",
        className
      )}
    >
      {/* Flat Geometric Memphis Decoration (Right-Center, Pointer-Events None) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 360 150"
        fill="none"
        className="pointer-events-none absolute right-[18%] sm:right-[22%] top-0 h-full w-[260px] sm:w-[320px] opacity-95 select-none hidden md:block"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Cobalt Quarter Circle */}
        <path d="M 60 0 A 75 75 0 0 0 135 75 L 135 0 Z" fill="#1769E8" />
        {/* White / Ivory Block */}
        <rect x="135" y="0" width="60" height="75" fill="#FFF9EF" />
        {/* Diagonal Ink Stripes inside white block */}
        <g clipPath="url(#memphis-stripe-clip)">
          <line x1="130" y1="12" x2="170" y2="-28" stroke="#172033" strokeWidth="7" />
          <line x1="130" y1="30" x2="188" y2="-28" stroke="#172033" strokeWidth="7" />
          <line x1="130" y1="48" x2="206" y2="-28" stroke="#172033" strokeWidth="7" />
          <line x1="130" y1="66" x2="215" y2="-19" stroke="#172033" strokeWidth="7" />
          <line x1="136" y1="78" x2="215" y2="-1" stroke="#172033" strokeWidth="7" />
          <line x1="154" y1="78" x2="215" y2="17" stroke="#172033" strokeWidth="7" />
          <line x1="172" y1="78" x2="215" y2="35" stroke="#172033" strokeWidth="7" />
        </g>
        <defs>
          <clipPath id="memphis-stripe-clip">
            <rect x="135" y="0" width="60" height="75" />
          </clipPath>
        </defs>
        {/* Deep Ink Square */}
        <rect x="108" y="75" width="42" height="75" fill="#172033" />
        {/* Sunburst Circle in lower center */}
        <circle cx="174" cy="112" r="24" fill="#FFD600" stroke="#FFF9EF" strokeWidth="6" />
        {/* Coral Semi-Circle */}
        <path d="M 195 0 A 68 68 0 0 1 195 136 Z" fill="#F04438" />
        {/* Dotted Grid */}
        {[0, 1, 2, 3, 4].map((col) =>
          [0, 1, 2, 3].map((row) => (
            <circle
              key={`dot-${col}-${row}`}
              cx={268 + col * 14}
              cy={58 + row * 14}
              r="2.2"
              fill="#172033"
            />
          ))
        )}
      </svg>

      {/* Content Layer */}
      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-xl space-y-1.5">
          {kicker && (
            <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#172033]/75">
              {kicker}
            </span>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#172033] leading-none">
              {title}
            </h1>
            <span className="h-[5px] w-9 rounded-full bg-[#F04438] shrink-0" aria-hidden="true" />
            {badge}
          </div>
          {description && (
            <p className="text-xs sm:text-[13.5px] font-medium text-[#172033]/85 leading-snug pt-0.5">
              {description}
            </p>
          )}
        </div>

        {action && (
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
            {action}
          </div>
        )}
      </div>
    </section>
  );
}

export type MemphisCornerVariant = "sunburst" | "cobalt" | "coral" | "stripes" | "mint";

export function MemphisCornerAccent({
  variant = "sunburst",
  className,
}: {
  variant?: MemphisCornerVariant;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 56 56"
      fill="none"
      className={cn(
        "pointer-events-none absolute top-0 right-0 h-11 w-11 select-none",
        className
      )}
    >
      {variant === "sunburst" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#FFD600" />
      )}
      {variant === "cobalt" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#1769E8" />
      )}
      {variant === "coral" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#F04438" />
      )}
      {variant === "mint" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#43A66B" />
      )}
      {variant === "stripes" && (
        <g>
          <line x1="16" y1="0" x2="56" y2="40" stroke="#172033" strokeWidth="5" />
          <line x1="30" y1="0" x2="56" y2="26" stroke="#172033" strokeWidth="5" />
          <line x1="44" y1="0" x2="56" y2="12" stroke="#172033" strokeWidth="5" />
        </g>
      )}
    </svg>
  );
}

export type PastelTone = "lavender" | "mint" | "coral" | "sunburst" | "cobalt";

const PASTEL_STYLES: Record<PastelTone, string> = {
  lavender: "bg-[#EDE9FE] text-[#4C1D95]",
  mint: "bg-[#DCFCE7] text-[#166534]",
  coral: "bg-[#FEE2E2] text-[#B91C1C]",
  sunburst: "bg-[#FEF08A] text-[#854D0E]",
  cobalt: "bg-[#DBEAFE] text-[#1E40AF]",
};

interface KpiMetricCardProps {
  label: string;
  value: React.ReactNode;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: PastelTone;
  corner?: MemphisCornerVariant;
  trend?: string;
  trendPositive?: boolean;
  progressPercent?: number;
  className?: string;
}

export function KpiMetricCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = "lavender",
  corner,
  trend,
  trendPositive = true,
  progressPercent,
  className,
}: KpiMetricCardProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white p-5 shadow-[0_1px_2px_rgba(23,32,51,0.04)] transition-colors hover:border-[#D4C9AC]",
        className
      )}
    >
      {corner && <MemphisCornerAccent variant={corner} />}
      <div className="relative z-10 flex items-center gap-4">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
            PASTEL_STYLES[tone]
          )}
        >
          <Icon className="h-5 w-5 stroke-[2]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#5B6475] truncate">{label}</span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#172033] tabular-nums leading-tight">
              {value}
            </span>
            {trend && (
              <span
                className={cn(
                  "text-xs font-bold tabular-nums",
                  trendPositive ? "text-[#16A34A]" : "text-[#F04438]"
                )}
              >
                {trend}
              </span>
            )}
          </div>
          {subtitle && (
            <span className="mt-0.5 block text-[11px] font-medium text-[#64748B] truncate">
              {subtitle}
            </span>
          )}
        </div>
      </div>

      {typeof progressPercent === "number" && (
        <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#F1ECE0]">
          <div
            className="h-full rounded-full bg-[#43A66B] transition-all duration-500"
            style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function SidebarMemphisFooter({ className }: { className?: string }) {
  return (
    <div className={cn("relative overflow-hidden pt-4 mt-2", className)}>
      <div className="relative flex items-end justify-between rounded-xl px-2 py-2">
        {/* Bottom-left Memphis geometric cluster */}
        <svg
          aria-hidden="true"
          viewBox="0 0 96 76"
          fill="none"
          className="h-[64px] w-[82px] -ml-3 -mb-3 shrink-0 select-none"
        >
          <path d="M 0 0 L 42 0 A 42 42 0 0 1 0 42 Z" fill="#F04438" />
          <path d="M 0 42 A 34 34 0 0 1 34 76 L 0 76 Z" fill="#1769E8" />
          <circle cx="50" cy="64" r="22" fill="#FFD600" />
          {[0, 1, 2].map((c) =>
            [0, 1, 2].map((r) => (
              <circle key={`sb-dot-${c}-${r}`} cx={46 + c * 9} cy={14 + r * 9} r="1.6" fill="#172033" />
            ))
          )}
        </svg>

        <div className="text-right pr-1 pb-1">
          <span className="block text-[10px] font-extrabold tracking-[0.06em] uppercase text-[#172033] leading-tight">
            SRM RMP
          </span>
          <span className="block text-[10px] font-extrabold tracking-[0.06em] uppercase text-[#172033] leading-tight">
            SKETCH CLUB
          </span>
          <span className="mt-1 inline-block h-[2px] w-6 rounded-full bg-[#172033]/60" />
        </div>
      </div>
    </div>
  );
}
