"use client";

import React, { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Locked Petal Pop × Memphis Design System Components
 * Palette:
 * - Sunburst Yellow: #FFD600
 * - Coral Red:       #F04438
 * - Cobalt Blue:     #1769E8
 * - Warm Ivory:      #FFF9EF
 * - Flat Card:       #FFFDF7
 * - Warm Stone:      #DDD6C5
 * - Subtle Divider:  #E8E1D1
 * - Ink Navy:        #172033
 * - Muted Slate:     #5C6475
 * - Success:         #22A06B / #43A66B
 */

export function MemphisBrandStarburst({
  className,
  size = 32,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={cn("shrink-0 select-none", className)}
    >
      <g fill="#F04438">
        {/* Vertical petal pair */}
        <rect x="15" y="2" width="6" height="32" rx="3" />
        {/* Horizontal petal pair */}
        <rect x="2" y="15" width="32" height="6" rx="3" />
        {/* Diagonal 45deg petal pair */}
        <rect
          x="15"
          y="2"
          width="6"
          height="32"
          rx="3"
          transform="rotate(45 18 18)"
        />
        {/* Diagonal 135deg petal pair */}
        <rect
          x="15"
          y="2"
          width="6"
          height="32"
          rx="3"
          transform="rotate(135 18 18)"
        />
      </g>
    </svg>
  );
}

export interface MemphisHeroBannerProps {
  title: string;
  description?: string;
  kicker?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  showAccentDash?: boolean;
  fullBleed?: boolean;
  hideSubtitleOnMobile?: boolean;
  className?: string;
}

export function MemphisHeroBanner({
  title,
  description,
  kicker,
  icon,
  badge,
  action,
  showAccentDash = true,
  fullBleed = true,
  hideSubtitleOnMobile = true,
  className,
}: MemphisHeroBannerProps) {
  const clipId = useId();
  const mobileClipId = useId();

  return (
    <section
      className={cn(
        "memphis-hero-preserve relative overflow-hidden bg-[#FFD600] border-b border-[#E5C200] text-[#172033] shadow-none",
        fullBleed ? "memphis-hero-bleed rounded-none" : "rounded-2xl border",
        className
      )}
    >
      {/* Mobile (<md) Memphis Geometric Accent Art — anchored cleanly to right edge */}
      <div
        aria-hidden="true"
        className="md:hidden pointer-events-none select-none absolute inset-y-0 right-0 z-0 w-[124px] sm:w-[164px] overflow-hidden"
      >
        <svg
          viewBox="0 0 180 132"
          fill="none"
          className="h-full w-full"
          preserveAspectRatio="xMaxYMid slice"
        >
          <defs>
            <clipPath id={mobileClipId}>
              <rect x="66" y="0" width="48" height="54" />
            </clipPath>
          </defs>
          {/* Cobalt Blue Quarter Circle (top-left of cluster) */}
          <path d="M 14 0 A 52 52 0 0 0 66 52 L 66 0 Z" fill="#1769E8" />
          {/* Ivory Square with Diagonal Ink Stripes */}
          <rect x="66" y="0" width="48" height="54" fill="#FFFDF7" />
          <g clipPath={`url(#${mobileClipId})`}>
            <line x1="60" y1="12" x2="96" y2="-24" stroke="#172033" strokeWidth="6" />
            <line x1="60" y1="26" x2="110" y2="-24" stroke="#172033" strokeWidth="6" />
            <line x1="60" y1="40" x2="124" y2="-24" stroke="#172033" strokeWidth="6" />
            <line x1="60" y1="54" x2="132" y2="-18" stroke="#172033" strokeWidth="6" />
            <line x1="72" y1="58" x2="132" y2="-2" stroke="#172033" strokeWidth="6" />
            <line x1="86" y1="58" x2="132" y2="12" stroke="#172033" strokeWidth="6" />
            <line x1="100" y1="58" x2="132" y2="26" stroke="#172033" strokeWidth="6" />
          </g>
          {/* Ink Navy Block (lower-left) */}
          <rect x="44" y="54" width="34" height="78" fill="#172033" />
          {/* Ivory Block + Sunburst Circle (lower-mid) */}
          <rect x="78" y="54" width="36" height="78" fill="#FFFDF7" />
          <circle cx="96" cy="90" r="14" fill="#FFD600" />
          {/* Coral Red Semi-Circle (hugging right edge) */}
          <path d="M 114 0 A 58 58 0 0 1 114 116 Z" fill="#F04438" />
          {/* Cobalt Blue Right-Corner Triangle Accent */}
          <polygon points="148,132 180,100 180,132" fill="#1769E8" />
          {/* Minimalist 3x3 Ink Dot Matrix */}
          {[0, 1, 2].map((col) =>
            [0, 1, 2].map((row) => (
              <circle
                key={`m-dot-${col}-${row}`}
                cx={144 + col * 11}
                cy={48 + row * 11}
                r="2"
                fill="#172033"
              />
            ))
          )}
        </svg>
      </div>

      {/* Zero-Collision 3-Zone Flex Layout: Left Title/Sub | Middle Geometric Art | Right Actions */}
      <div className="relative z-10 flex flex-col gap-3 sm:gap-4 md:flex-row md:items-center md:justify-between px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-6">
        {/* Left Zone */}
        <div className="min-w-0 flex-1 max-w-2xl space-y-1 sm:space-y-1.5 pr-24 sm:pr-36 md:pr-0">
          {kicker && (
            <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#172033]/80">
              {kicker}
            </span>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {icon && (
              <span className="inline-flex items-center justify-center text-[#172033] shrink-0">
                {icon}
              </span>
            )}
            <h1 className="text-[22px] sm:text-[32px] lg:text-[38px] font-black tracking-tight text-[#172033] leading-[1.08]">
              {title}
            </h1>
            {showAccentDash && (
              <span
                className="h-[4px] sm:h-[5px] w-8 sm:w-10 rounded-full bg-[#F04438] shrink-0 self-end mb-1 sm:mb-1.5"
                aria-hidden="true"
              />
            )}
            {badge && <div className="shrink-0">{badge}</div>}
          </div>
          {description && (
            <p
              className={cn(
                "text-[12.5px] sm:text-[14px] font-medium text-[#172033]/85 leading-snug pt-0.5",
                hideSubtitleOnMobile && "hidden sm:block"
              )}
            >
              {description}
            </p>
          )}
        </div>

        {/* Middle Zone: Dedicated non-overlapping track for Memphis Geometric SVG Artwork (md+) */}
        <div
          aria-hidden="true"
          className="hidden md:flex items-stretch justify-center shrink-0 pointer-events-none select-none -my-5 sm:-my-6 w-[180px] lg:w-[240px] xl:w-[300px] overflow-hidden"
        >
          <svg
            viewBox="0 0 320 132"
            fill="none"
            className="h-full w-full min-h-[112px]"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <clipPath id={clipId}>
                <rect x="96" y="0" width="60" height="66" />
              </clipPath>
            </defs>
            {/* Cobalt Quarter Circle */}
            <path d="M 28 0 A 68 68 0 0 0 96 68 L 96 0 Z" fill="#1769E8" />
            {/* Ivory Block with Diagonal Ink Stripes */}
            <rect x="96" y="0" width="60" height="66" fill="#FFFDF7" />
            <g clipPath={`url(#${clipId})`}>
              <line x1="90" y1="12" x2="132" y2="-30" stroke="#172033" strokeWidth="7" />
              <line x1="90" y1="28" x2="148" y2="-30" stroke="#172033" strokeWidth="7" />
              <line x1="90" y1="44" x2="164" y2="-30" stroke="#172033" strokeWidth="7" />
              <line x1="90" y1="60" x2="172" y2="-22" stroke="#172033" strokeWidth="7" />
              <line x1="98" y1="70" x2="172" y2="-4" stroke="#172033" strokeWidth="7" />
              <line x1="114" y1="70" x2="172" y2="12" stroke="#172033" strokeWidth="7" />
              <line x1="130" y1="70" x2="172" y2="28" stroke="#172033" strokeWidth="7" />
            </g>
            {/* Ink Navy Block */}
            <rect x="68" y="66" width="44" height="66" fill="#172033" />
            {/* Ivory lower square behind yellow circle */}
            <rect x="112" y="66" width="44" height="66" fill="#FFFDF7" />
            {/* Sunburst Yellow Circle */}
            <circle cx="134" cy="99" r="20" fill="#FFD600" />
            {/* Coral Semi-Circle */}
            <path d="M 156 0 A 66 66 0 0 1 156 132 Z" fill="#F04438" />
            {/* Dot Matrix */}
            {[0, 1, 2, 3, 4].map((col) =>
              [0, 1, 2, 3].map((row) => (
                <circle
                  key={`dot-${col}-${row}`}
                  cx={236 + col * 14}
                  cy={52 + row * 14}
                  r="2.2"
                  fill="#172033"
                />
              ))
            )}
          </svg>
        </div>

        {/* Right Zone: Opaque Action Buttons or Scope Dropdown */}
        {action && (
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
            {action}
          </div>
        )}
      </div>
    </section>
  );
}

/** Backward-compatible alias for all admin pages */
export const ModuleHeroBanner = MemphisHeroBanner;

export type MemphisCornerVariant =
  | "yellow"
  | "blue"
  | "coral"
  | "stripes"
  | "sunburst"
  | "cobalt"
  | "mint";

export function MemphisCornerAccent({
  variant = "yellow",
  className,
}: {
  variant?: MemphisCornerVariant;
  className?: string;
}) {
  const normalized =
    variant === "yellow"
      ? "sunburst"
      : variant === "blue"
        ? "cobalt"
        : variant;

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
      {normalized === "sunburst" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#FFD600" />
      )}
      {normalized === "cobalt" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#1769E8" />
      )}
      {normalized === "coral" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#F04438" />
      )}
      {normalized === "mint" && (
        <path d="M 14 0 A 42 42 0 0 0 56 42 L 56 0 Z" fill="#22A06B" />
      )}
      {normalized === "stripes" && (
        <g>
          <line x1="16" y1="0" x2="56" y2="40" stroke="#172033" strokeWidth="5" />
          <line x1="30" y1="0" x2="56" y2="26" stroke="#172033" strokeWidth="5" />
          <line x1="44" y1="0" x2="56" y2="12" stroke="#172033" strokeWidth="5" />
        </g>
      )}
    </svg>
  );
}

export interface MemphisCardProps extends React.HTMLAttributes<HTMLDivElement> {
  cornerAccent?: MemphisCornerVariant;
  padded?: boolean;
}

export function MemphisCard({
  cornerAccent,
  padded = true,
  className,
  children,
  ...props
}: MemphisCardProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] shadow-none transition-colors hover:border-[#C9C0AC]",
        padded && "p-5",
        className
      )}
      {...props}
    >
      {cornerAccent && <MemphisCornerAccent variant={cornerAccent} />}
      {children}
    </div>
  );
}

export interface MemphisFilterPillProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  activeTone?: "yellow" | "ink";
  count?: number | string;
  icon?: React.ReactNode;
}

export function MemphisFilterPill({
  active = false,
  activeTone = "yellow",
  count,
  icon,
  className,
  children,
  ...props
}: MemphisFilterPillProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30",
        active
          ? activeTone === "ink"
            ? "bg-[#172033] text-[#FFFDF7] border border-[#172033]"
            : "bg-[#FFD600] text-[#172033] border border-[#E5C200]"
          : "bg-[#FFFDF7] text-[#172033] border border-[#DDD6C5] hover:border-[#C9C0AC] hover:bg-[#FAF4E6]",
        className
      )}
      {...props}
    >
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
      {count !== undefined && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full min-w-[20px] px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
            active
              ? activeTone === "ink"
                ? "bg-white/20 text-[#FFFDF7]"
                : "bg-[#172033]/12 text-[#172033]"
              : "bg-[#F0E9D8] text-[#5C6475]"
          )}
        >
          {count}
        </span>
      )}
    </button>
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
        "relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-3.5 sm:p-5 shadow-none transition-colors hover:border-[#C9C0AC]",
        className
      )}
    >
      {corner && <MemphisCornerAccent variant={corner} className="h-9 w-9 sm:h-11 sm:w-11" />}
      <div className="relative z-10 flex items-center gap-3 sm:gap-4">
        <div
          className={cn(
            "flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl",
            PASTEL_STYLES[tone]
          )}
        >
          <Icon className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold text-[#5C6475] truncate">{label}</span>
          </div>
          <div className="mt-0.5 flex items-baseline gap-1.5 sm:gap-2">
            <span className="text-xl sm:text-[28px] font-black tracking-tight text-[#172033] tabular-nums leading-tight">
              {value}
            </span>
            {trend && (
              <span
                className={cn(
                  "text-[11px] sm:text-xs font-bold tabular-nums",
                  trendPositive ? "text-[#22A06B]" : "text-[#F04438]"
                )}
              >
                {trend}
              </span>
            )}
          </div>
          {subtitle && (
            <span className="mt-0.5 block text-[10.5px] sm:text-[11px] font-medium text-[#5C6475] truncate">
              {subtitle}
            </span>
          )}
        </div>
      </div>

      {typeof progressPercent === "number" && (
        <div className="mt-3 sm:mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
          <div
            className="h-full rounded-full bg-[#22A06B] transition-all duration-500"
            style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export function SidebarMemphisFooter({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden border-t border-[#E8E1D1]/70 bg-[#FFFDF7] pt-2 pb-4 px-3.5 -mx-3.5",
        className
      )}
    >
      <div className="relative flex items-center justify-between gap-2.5">
        {/* Bottom-left Memphis geometric cluster — crisp scaled h-14 */}
        <svg
          aria-hidden="true"
          viewBox="0 0 116 92"
          fill="none"
          preserveAspectRatio="xMinYMid meet"
          className="h-14 w-[70px] shrink-0 select-none block rounded-lg overflow-hidden"
        >
          {/* Coral quarter-circle top-left */}
          <path d="M 0 0 L 48 0 A 48 48 0 0 1 0 48 Z" fill="#F04438" />
          {/* Cobalt blue quarter-circle lower-left */}
          <path d="M 0 44 A 48 48 0 0 1 48 92 L 0 92 Z" fill="#1769E8" />
          {/* Sunburst yellow circle overlapping bottom */}
          <circle cx="54" cy="78" r="28" fill="#FFD600" />
          {/* Crisp 4x4 dot matrix */}
          {[0, 1, 2, 3].map((c) =>
            [0, 1, 2, 3].map((r) => (
              <circle
                key={`sb-dot-${c}-${r}`}
                cx={54 + c * 10}
                cy={14 + r * 10}
                r="1.7"
                fill="#172033"
              />
            ))
          )}
        </svg>

        <div className="text-left shrink-0 pr-0.5">
          <span className="block text-[11px] font-black tracking-[0.04em] uppercase text-[#172033] leading-tight">
            SRM RMP
          </span>
          <span className="block text-[11px] font-black tracking-[0.04em] uppercase text-[#172033] leading-tight">
            SKETCH CLUB
          </span>
          <span className="mt-1.5 block h-[2px] w-7 rounded-full bg-[#172033]" />
        </div>
      </div>
    </div>
  );
}
