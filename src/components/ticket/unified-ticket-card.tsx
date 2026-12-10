"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Calendar,
  MapPin,
  QrCode,
  RefreshCw,
  Ticket as TicketIcon,
  Users,
  CheckCircle2,
} from "lucide-react";
import { TicketDesignData } from "@/lib/validations/ticket-schemas";
import { DEFAULT_UNIFIED_TICKET_DESIGN } from "@/lib/ticket/ticket-renderer";
import { MemphisBrandStarburst } from "@/components/theme/memphis-ui";

function isLightHexColor(hex?: string): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma > 0.6;
}

export interface UnifiedTicketCardProps {
  design: TicketDesignData;
  event: {
    title: string;
    category?: string;
    venue?: string;
    venueMode?: string;
    startDate?: string;
    endDate?: string;
    organizerName?: string;
  };
  attendee: {
    name: string;
    email?: string;
    teamName?: string | null;
    ticketNumber: string;
    ticketStatus?: "active" | "revoked" | "cancelled";
    attendanceStatus?: "not_attended" | "checked_in" | "not_checked_in" | string;
  };
  qr: {
    type: "synthetic" | "live" | "static";
    qrDataUrl?: string | null;
    secondsRemaining?: number;
    isLoading?: boolean;
    error?: string | null;
    onRefresh?: () => void;
  };
  showVariableKeys?: boolean;
  previewMode?: boolean;
  className?: string;
  responsive?: boolean;
}

export function UnifiedTicketCard({
  design,
  event,
  attendee,
  qr,
  showVariableKeys = false,
  previewMode = false,
  className = "",
  responsive = false,
}: UnifiedTicketCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [design?.backgroundImage?.url]);

  const safeCanvas = design?.canvas ?? DEFAULT_UNIFIED_TICKET_DESIGN.canvas;
  const safeTheme = design?.theme ?? DEFAULT_UNIFIED_TICKET_DESIGN.theme;
  const safeStub = design?.stub ?? DEFAULT_UNIFIED_TICKET_DESIGN.stub;
  const qrConfig = design?.qr ?? DEFAULT_UNIFIED_TICKET_DESIGN.qr;
  const elementsList = Array.isArray(design?.elements) ? design.elements : [];

  const canvasW = safeCanvas?.width || DEFAULT_UNIFIED_TICKET_DESIGN.canvas.width || 800;
  const canvasH = safeCanvas?.height || DEFAULT_UNIFIED_TICKET_DESIGN.canvas.height || 380;

  useEffect(() => {
    if (!outerRef.current) return;
    const updateScale = () => {
      setIsDesktopViewport(window.innerWidth >= 768);
      const el = outerRef.current;
      if (!el) return;
      const availableW = el.clientWidth;
      if (availableW > 0 && availableW < canvasW) {
        setScale(Math.max(0.35, availableW / canvasW));
      } else {
        setScale(1);
      }
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    if (typeof ResizeObserver === "undefined") {
      return () => window.removeEventListener("resize", updateScale);
    }
    const observer = new ResizeObserver(updateScale);
    observer.observe(outerRef.current);
    return () => {
      window.removeEventListener("resize", updateScale);
      observer.disconnect();
    };
  }, [canvasW]);

  // Position mapping to CSS background-position
  const positionMap: Record<string, string> = {
    center: "center center",
    top: "center top",
    bottom: "center bottom",
    left: "left center",
    right: "right center",
    "top-left": "left top",
    "top-right": "right top",
    "bottom-left": "left bottom",
    "bottom-right": "right bottom",
  };

  const bgPosition = positionMap[design?.backgroundImage?.position || "center"] || "center center";
  const bgFit = design?.backgroundImage?.fit || "cover";
  const trimmedBgUrl = design?.backgroundImage?.url?.trim() || "";
  const hasBgImage = Boolean(trimmedBgUrl && !imageFailed);

  // Formatted date string (safe against non-ISO preview text)
  const displayDate = (() => {
    if (showVariableKeys) return "{{start_date}}";
    if (!event.startDate) return "Saturday, Nov 21 • 10:00 AM";
    const parsed = new Date(event.startDate);
    if (Number.isNaN(parsed.getTime())) return event.startDate;
    return parsed.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  })();

  const displayTitle = showVariableKeys
    ? "{{event_title}}"
    : event.title || "Sample Event Name";

  const displayVenue = showVariableKeys
    ? "{{venue}}"
    : event.venue || "Campus Auditorium, Zone 1";

  const displayAttendee = showVariableKeys
    ? "{{attendee_name}}"
    : attendee.name || "Participant Name";

  const displayTicketNumber = showVariableKeys
    ? "{{ticket_number}}"
    : attendee.ticketNumber || "TKT-2026-0001";

  const hasTeam = !showVariableKeys && Boolean(attendee.teamName && attendee.teamName.trim().length > 0);
  const displayTeam = showVariableKeys ? "{{team_name}}" : attendee.teamName;

  const isCheckedIn = attendee.attendanceStatus === "checked_in";
  const isRevoked = attendee.ticketStatus === "revoked";

  const accentColor = safeTheme?.accent || "#E63946";
  const rawBg = safeTheme?.background?.trim();
  const bgColor = !rawBg || rawBg === "transparent" ? "#FAF8F3" : rawBg;
  const borderColor = safeTheme?.borderColor || "#E7E0D3";
  const isLightTheme = isLightHexColor(bgColor);
  const textColor = safeTheme?.textColor || (isLightTheme ? "#172033" : "#F3F4F6");
  const secondaryTextColor = safeTheme?.secondaryTextColor || (isLightTheme ? "#5C6475" : "#D1D5DB");
  const accentTextColor = isLightHexColor(accentColor) ? "#172033" : "#FFFFFF";

  const admissionLabel = event.venueMode
    ? event.venueMode === "in-person"
      ? "IN-PERSON"
      : event.venueMode.toUpperCase()
    : "CONFIRMED";

  const hasCustomElements = elementsList.length > 0;

  const getCustomElementValue = (el: any) => {
    const isBound = Boolean(el.bindingKey && el.bindingKey !== "custom");
    if (showVariableKeys && isBound) {
      return `{{${el.bindingKey}}}`;
    }
    if (previewMode && isBound && typeof el.sampleValue === "string") {
      return el.sampleValue;
    }
    switch (el.bindingKey) {
      case "event_title":
        return event.title ? displayTitle : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : displayTitle);
      case "attendee_name":
        return attendee.name ? displayAttendee : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : displayAttendee);
      case "ticket_number":
        return attendee.ticketNumber ? displayTicketNumber : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : displayTicketNumber);
      case "venue":
        return event.venue ? displayVenue : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : displayVenue);
      case "start_date":
        return event.startDate ? displayDate : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : displayDate);
      case "team_name":
        return attendee.teamName !== undefined && attendee.teamName !== null ? (displayTeam || "") : (el.sampleValue !== undefined && el.sampleValue !== null ? el.sampleValue : (displayTeam || ""));
      case "category":
        return event.category || el.sampleValue || "ADMIT ONE";
      case "status":
        return admissionLabel || el.sampleValue || "CONFIRMED";
      case "custom":
      default:
        return el.text !== undefined && el.text !== null ? el.text : "";
    }
  };

  const isScaledDesktop = (!responsive || isDesktopViewport) && scale < 1;

  return (
    <div
      ref={outerRef}
      className="w-full flex justify-center overflow-hidden"
      style={
        isScaledDesktop
          ? { height: `${Math.round(canvasH * scale)}px` }
          : undefined
      }
    >
    <div
      className={`unified-ticket-wrapper relative select-none shrink-0 print:m-0 print:p-0 ${
        responsive
          ? "w-full max-w-[390px] sm:max-w-md md:max-w-none md:w-[800px] md:h-[380px] print:w-[800px] print:h-[380px]"
          : ""
      } ${className}`}
      style={
        responsive
          ? isScaledDesktop
            ? {
                transform: `scale(${scale})`,
                transformOrigin: "top center",
              }
            : undefined
          : {
              width: `${canvasW}px`,
              height: `${canvasH}px`,
              transform: isScaledDesktop ? `scale(${scale})` : undefined,
              transformOrigin: "top center",
            }
      }
    >
      {/* Container Ticket Card */}
      <div
        className={`unified-ticket-root w-full rounded-[20px] border flex overflow-hidden relative print:border-neutral-300 print:shadow-none ${
          isLightTheme
            ? "text-[#172033] shadow-[0_14px_34px_-16px_rgba(23,32,51,0.18)]"
            : "text-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)]"
        } ${
          responsive ? "h-auto md:h-full flex-col md:flex-row" : "h-full flex-row"
        }`}
        style={{
          backgroundColor: bgColor,
          borderColor: isLightTheme ? "#172033" : borderColor,
        }}
      >
        {/* Subtle Architectural Texture & Accent Spotlight (when no custom image and dark theme) */}
        {!hasBgImage && !isLightTheme && (
          <div
            className="absolute inset-0 z-0 pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(circle at 12% 18%, ${accentColor}1c 0%, transparent 48%), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)`,
              backgroundSize: "100% 100%, 18px 18px",
            }}
          />
        )}

        {/* Inner Hairline Frame (dark theme only) */}
        {!isLightTheme && (
          <div className="absolute inset-[1px] rounded-[19px] ring-1 ring-inset ring-white/10 pointer-events-none z-20" />
        )}

        {/* Layer 0: Background Artwork if present */}
        {hasBgImage && (
          <div
            className="ticket-bg-layer absolute inset-0 z-0 pointer-events-none overflow-hidden print:opacity-100"
            style={{
              backgroundImage: `url(${design.backgroundImage!.url})`,
              backgroundSize: bgFit,
              backgroundPosition: bgPosition,
              backgroundRepeat: "no-repeat",
            }}
          >
            {/* Hidden image element to detect network/URL load failures safely */}
            <img
              src={design.backgroundImage!.url}
              alt=""
              className="hidden"
              onError={() => setImageFailed(true)}
            />

            {/* Configurable Readability Contrast Overlay */}
            <div
              className="absolute inset-0"
              style={{
                backgroundColor:
                  design.backgroundImage!.overlayColor ||
                  (isLightTheme ? "#FFFDF7" : "#0B0D11"),
                opacity:
                  design.backgroundImage!.overlayOpacity ??
                  (isLightTheme ? 0.68 : 0.45),
              }}
            />
          </div>
        )}

        {/* Fallback pattern when background image was attempted but failed to load */}
        {imageFailed && (
          <div className="absolute inset-0 z-0 bg-neutral-900 flex items-center justify-center text-neutral-600 text-xs">
            <span>[Background Image Unavailable - Using Neutral Theme]</span>
          </div>
        )}

        {/* Layer 1: MAIN PASS (Custom Elements or Starter Pass Layout) */}
        {hasCustomElements ? (
          <div className="custom-elements-container flex-1 relative z-10 overflow-hidden">
            {elementsList.map((el) => {
              const val = getCustomElementValue(el);
              return (
                <div
                  key={el.id}
                  style={{
                    position: "absolute",
                    left: `${el.x}px`,
                    top: `${el.y}px`,
                    width: `${el.width}px`,
                    height: `${el.height}px`,
                    zIndex: el.zIndex,
                    color: el.color || textColor,
                    fontSize: `${el.fontSize || 14}px`,
                    fontWeight: el.fontWeight || "normal",
                    textAlign: el.alignment || "left",
                    letterSpacing: el.letterSpacing !== undefined ? `${el.letterSpacing}px` : undefined,
                    lineHeight: el.lineHeight !== undefined ? `${el.lineHeight}` : undefined,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                    display: "flex",
                    alignItems: "center",
                    justifyContent:
                      el.alignment === "center"
                        ? "center"
                        : el.alignment === "right"
                        ? "flex-end"
                        : "flex-start",
                  }}
                >
                  <span className="truncate w-full">{val}</span>
                </div>
              );
            })}
          </div>
        ) : isLightTheme ? (
          /* Memphis Editorial Light Pass Layout */
          <div
            className="main-pass flex-1 p-7 sm:p-8 flex flex-col justify-between relative z-10 overflow-hidden"
            style={{
              backgroundColor: hasBgImage ? "transparent" : safeTheme?.surface || bgColor,
              color: textColor,
            }}
          >
            {/* Top-right diagonal ink stripes accent */}
            <svg
              aria-hidden="true"
              viewBox="0 0 112 72"
              fill="none"
              className="pointer-events-none absolute top-0 right-5 h-16 w-28 select-none z-0"
            >
              <line x1="8" y1="68" x2="58" y2="2" stroke="#172033" strokeWidth="7" />
              <line x1="28" y1="68" x2="78" y2="2" stroke="#172033" strokeWidth="7" />
              <line x1="48" y1="68" x2="98" y2="2" stroke="#172033" strokeWidth="7" />
              <line x1="68" y1="68" x2="114" y2="8" stroke="#172033" strokeWidth="7" />
            </svg>

            {/* Bottom-right Sunburst Yellow Circle + Monochrome Architectural Accent */}
            <svg
              aria-hidden="true"
              viewBox="0 0 320 220"
              fill="none"
              className="pointer-events-none absolute bottom-0 right-0 h-[215px] w-[315px] select-none z-0"
            >
              <circle cx="215" cy="112" r="82" fill="#FFD600" />
              {/* Modernist monochrome architectural building silhouette */}
              <polygon points="48,220 256,88 320,122 320,220" fill="#E5E7EB" />
              <polygon points="48,220 256,88 256,220" fill="#D1D5DB" />
              <polygon points="256,88 320,122 320,220 256,220" fill="#F3F4F6" />
              {/* Architectural grid windows */}
              <polygon points="188,144 236,114 236,140 188,168" fill="#1F2937" />
              <polygon points="132,178 178,150 178,175 132,202" fill="#374151" />
              <polygon points="188,176 236,148 236,174 188,200" fill="#111827" />
              <polygon points="188,204 236,178 236,204 188,220" fill="#374151" />
              <polygon points="82,206 124,182 124,205 82,220" fill="#4B5563" />
              <line x1="256" y1="88" x2="256" y2="220" stroke="#9CA3AF" strokeWidth="2" />
            </svg>

            {/* Bottom-left Cobalt Blue Quarter-Circle */}
            <svg
              aria-hidden="true"
              viewBox="0 0 64 64"
              fill="none"
              className="pointer-events-none absolute bottom-0 left-0 h-16 w-16 select-none z-0"
            >
              <path d="M 0 0 A 64 64 0 0 1 64 64 L 0 64 Z" fill="#1769E8" />
            </svg>

            {/* Top Kicker + Coral Accent Dash */}
            <div className="relative z-10 flex items-center gap-3">
              <span
                className="text-[12px] font-black uppercase tracking-[0.14em]"
                style={{ color: textColor }}
              >
                {showVariableKeys ? "{{category}}" : (event.category || "HACKATHON")}
              </span>
              <span
                className="h-[3.5px] w-11 rounded-full shrink-0"
                style={{ backgroundColor: accentColor }}
              />
            </div>

            {/* Bold Editorial Event Title + Date & Venue */}
            <div className="relative z-10 my-auto py-3 max-w-[330px] space-y-3.5">
              <h1
                className="text-[32px] sm:text-[38px] font-black uppercase tracking-[-0.03em] leading-[0.98] line-clamp-2"
                style={{
                  color: textColor,
                  fontFamily:
                    safeTheme?.fontFamily === "serif"
                      ? "Georgia, serif"
                      : safeTheme?.fontFamily === "mono"
                      ? "monospace"
                      : "inherit",
                }}
              >
                {displayTitle}
              </h1>

              <div className="space-y-1.5 text-[13px] font-semibold" style={{ color: secondaryTextColor }}>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 shrink-0" style={{ color: secondaryTextColor }} />
                  <span className="truncate">{displayDate}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0" style={{ color: secondaryTextColor }} />
                  <span className="truncate max-w-[260px]">{displayVenue}</span>
                </div>
              </div>
            </div>

            {/* Bottom Dot Grid + Coral Team / Holder Badge */}
            <div className="relative z-10 space-y-3">
              {/* 5x3 Memphis Dot Grid */}
              <svg
                aria-hidden="true"
                viewBox="0 0 80 40"
                fill="none"
                className="h-8 w-16 select-none"
              >
                {[0, 1, 2, 3, 4].map((c) =>
                  [0, 1, 2].map((r) => (
                    <circle
                      key={`tkt-dot-${c}-${r}`}
                      cx={6 + c * 15}
                      cy={6 + r * 13}
                      r="2.2"
                      fill={textColor}
                    />
                  ))
                )}
              </svg>

              <div className="flex items-center gap-2.5">
                <span
                  className="inline-flex items-center rounded-xl px-4 py-1.5 text-xs font-extrabold tracking-tight shadow-xs max-w-[240px] truncate"
                  style={{ backgroundColor: accentColor, color: accentTextColor }}
                >
                  {hasTeam ? displayTeam : displayAttendee}
                </span>
                {hasTeam && (
                  <span className="text-[11px] font-bold text-[#172033]/80 bg-[#FFFDF7]/90 px-2.5 py-1 rounded-lg border border-[#E7E0D3] truncate max-w-[160px]">
                    {displayAttendee}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`main-pass flex-1 p-7 sm:p-8 flex flex-col justify-between relative z-10 ${
              hasBgImage
                ? "bg-gradient-to-r from-black/75 via-black/55 to-black/65 backdrop-blur-[1px]"
                : "bg-transparent"
            }`}
          >
            {/* Header Row: Official Club Mark + Pass Serial */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-2">
                  <img
                    src="/assets/sketch-isometric-mark.png"
                    alt="SKETCH"
                    className="h-6 w-6 rounded-md object-contain bg-white/10 p-0.5 border border-white/15"
                  />
                  <span
                    className="text-xs font-extrabold tracking-[0.22em] uppercase"
                    style={{ color: textColor }}
                  >
                    {event.organizerName || "SKETCH"}
                  </span>
                </div>

                {event.category && (
                  <>
                    <span className="h-3.5 w-[1px] bg-white/20" />
                    <span
                      className="text-[10px] font-semibold uppercase tracking-[0.16em] truncate"
                      style={{ color: accentColor }}
                    >
                      {event.category}
                    </span>
                  </>
                )}
              </div>

              <div
                className="font-mono text-[11px] font-semibold tracking-wider bg-white/[0.08] px-2.5 py-1 rounded-md border border-white/15 shrink-0"
                style={{ color: textColor }}
              >
                {displayTicketNumber}
              </div>
            </div>

            {/* Event Title & Schedule/Venue Row */}
            <div className="my-auto py-4 space-y-3">
              <h1
                className="text-2xl sm:text-[30px] font-extrabold tracking-tight leading-[1.12] line-clamp-2"
                style={{
                  color: textColor,
                  fontFamily:
                    safeTheme?.fontFamily === "serif"
                      ? "Georgia, serif"
                      : safeTheme?.fontFamily === "mono"
                      ? "monospace"
                      : "inherit",
                }}
              >
                {displayTitle}
              </h1>

              <div
                className="flex flex-wrap items-center gap-y-1.5 gap-x-5 text-xs"
                style={{ color: secondaryTextColor }}
              >
                <div className="flex items-center gap-2">
                  <Calendar
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: accentColor }}
                  />
                  <span className="font-medium tracking-tight">{displayDate}</span>
                </div>

                <div className="flex items-center gap-2">
                  <MapPin
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: accentColor }}
                  />
                  <span className="font-medium tracking-tight truncate max-w-[270px]">
                    {displayVenue}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Attendee & Meta Row */}
            <div className="pt-3.5 border-t border-white/15 flex items-end justify-between gap-4">
              <div className="min-w-0">
                <span
                  className="text-[9px] uppercase tracking-[0.18em] font-semibold block mb-0.5 opacity-75"
                  style={{ color: secondaryTextColor }}
                >
                  Holder
                </span>
                <span
                  className="font-bold text-sm sm:text-base tracking-tight truncate block"
                  style={{ color: textColor }}
                >
                  {displayAttendee}
                </span>
              </div>

              {hasTeam && (
                <div className="min-w-0">
                  <span
                    className="text-[9px] uppercase tracking-[0.18em] font-semibold block mb-0.5 opacity-75"
                    style={{ color: secondaryTextColor }}
                  >
                    Team
                  </span>
                  <span
                    className="font-semibold text-xs sm:text-sm truncate flex items-center gap-1.5"
                    style={{ color: textColor }}
                  >
                    <Users className="h-3 w-3 shrink-0" style={{ color: secondaryTextColor }} />
                    {displayTeam}
                  </span>
                </div>
              )}

              <div className="text-right shrink-0">
                <span
                  className="text-[9px] uppercase tracking-[0.18em] font-semibold block mb-0.5 opacity-75"
                  style={{ color: secondaryTextColor }}
                >
                  Access
                </span>
                <span
                  className="font-bold text-[11px] tracking-[0.14em] uppercase"
                  style={{ color: accentColor }}
                >
                  {admissionLabel}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Layer 2: Perforated Divider (Notches & Perforation Line) */}
        {(safeStub?.perforationPosition ?? "right") === "right" && (
          <>
            {/* Desktop / Landscape Vertical Divider */}
            <div className={`perforated-divider relative w-0 ${responsive ? "hidden md:flex" : "flex"} flex-col justify-between items-center py-0 z-20`}>
              {/* Top semicircular notch */}
              <div
                className={`w-5 h-5 -mt-2.5 rounded-full border print:bg-white print:border-neutral-400 ${
                  isLightTheme
                    ? "bg-[#FFFDF7] border-[#172033]/60"
                    : "bg-[#0A0B0D] border-white/15"
                }`}
              />
              {/* Vertical perforation line */}
              <div
                className={`h-full border-r border-dashed my-1 print:border-neutral-400 ${
                  isLightTheme ? "border-[#172033]/35" : "border-white/25"
                }`}
              />
              {/* Bottom semicircular notch */}
              <div
                className={`w-5 h-5 -mb-2.5 rounded-full border print:bg-white print:border-neutral-400 ${
                  isLightTheme
                    ? "bg-[#FFFDF7] border-[#172033]/60"
                    : "bg-[#0A0B0D] border-white/15"
                }`}
              />
            </div>

            {/* Mobile Portrait Horizontal Divider (when responsive) */}
            {responsive && (
              <div className="perforated-divider-horizontal relative h-0 w-full flex md:hidden items-center justify-between px-0 z-20">
                {/* Left semicircular notch */}
                <div
                  className={`w-5 h-5 -ml-2.5 rounded-full border ${
                    isLightTheme
                      ? "bg-[#FFFDF7] border-[#172033]/60"
                      : "bg-[#0A0B0D] border-white/15"
                  }`}
                />
                {/* Horizontal perforation line */}
                <div
                  className={`w-full border-b border-dashed mx-1 ${
                    isLightTheme ? "border-[#172033]/35" : "border-white/25"
                  }`}
                />
                {/* Right semicircular notch */}
                <div
                  className={`w-5 h-5 -mr-2.5 rounded-full border ${
                    isLightTheme
                      ? "bg-[#FFFDF7] border-[#172033]/60"
                      : "bg-[#0A0B0D] border-white/15"
                  }`}
                />
              </div>
            )}
          </>
        )}

        {/* Layer 3: DETACHABLE VERIFICATION STUB */}
        {(safeStub?.perforationPosition ?? "right") === "right" && (
          <div
            className={`verification-stub p-5 sm:p-6 flex flex-col items-center justify-between text-center relative z-10 overflow-hidden ${
              responsive
                ? "w-full md:w-[240px] md:h-full border-t md:border-t-0"
                : ""
            } ${
              isLightTheme
                ? "bg-[#FFD600] text-[#172033]"
                : hasBgImage
                ? "bg-[#111315]/90 backdrop-blur-md border-l border-white/15"
                : "bg-[#181B1E] border-l border-white/15"
            }`}
            style={
              responsive
                ? undefined
                : {
                    width: `${safeStub?.stubWidth || 240}px`,
                  }
            }
          >
            {/* Bottom-right Coral Arc on Light Memphis Stub */}
            {isLightTheme && (
              <svg
                aria-hidden="true"
                viewBox="0 0 64 64"
                fill="none"
                className="pointer-events-none absolute bottom-0 right-0 h-14 w-14 select-none z-0"
              >
                <path d="M 64 0 A 64 64 0 0 0 0 64 L 64 64 Z" fill="#F04438" />
              </svg>
            )}

            {/* Stub Header */}
            <div className="relative z-10 w-full flex items-center justify-center gap-2">
              {isLightTheme ? (
                <>
                  <MemphisBrandStarburst size={22} />
                  <div className="text-left">
                    <span className="text-[12px] font-black uppercase tracking-[0.06em] text-[#172033] block leading-tight">
                      {safeStub?.badgeText || "SUBMIT PASS"}
                    </span>
                    <span className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#172033]/80 block">
                      Check-In Pass
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-1 w-full">
                  <div className="flex items-center justify-center gap-1.5">
                    <TicketIcon
                      className="h-3 w-3"
                      style={{ color: accentColor }}
                    />
                    <span
                      style={{ color: accentColor }}
                      className="text-[10px] font-extrabold uppercase tracking-[0.18em] block"
                    >
                      {safeStub?.badgeText || "ADMIT ONE"}
                    </span>
                  </div>
                  <span
                    className="text-[9px] block font-mono tracking-widest uppercase"
                    style={{ color: secondaryTextColor }}
                  >
                    Check-In Pass
                  </span>
                </div>
              )}
            </div>

            {/* High-Contrast Crisp White QR Card Container */}
            <div
              className={`relative z-10 p-3 bg-white rounded-2xl flex flex-col items-center justify-center ${
                isLightTheme
                  ? "shadow-sm border border-[#172033]/10"
                  : "shadow-xl border border-white/80"
              }`}
            >
              {(qr.type === "live" || qr.type === "static") && qr.qrDataUrl ? (
                <div className="relative">
                  <img
                    src={qr.qrDataUrl}
                    alt="Ticket QR Code"
                    className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
                  />
                  {isCheckedIn && (
                    <div className="absolute inset-0 bg-emerald-600/95 rounded-lg flex flex-col items-center justify-center text-white p-1 text-center font-bold text-xs">
                      <CheckCircle2 className="h-6 w-6 mb-0.5" />
                      <span>CHECKED IN</span>
                    </div>
                  )}
                </div>
              ) : qr.isLoading ? (
                <div className="w-24 h-24 sm:w-28 sm:h-28 flex flex-col items-center justify-center text-neutral-400">
                  <RefreshCw className="h-6 w-6 animate-spin mb-1 text-neutral-600" />
                  <span className="text-[9px] font-mono">Generating...</span>
                </div>
              ) : (
                /* Synthetic Preview QR Code */
                <div className="flex flex-col items-center justify-center">
                  <div className="w-28 h-28 sm:w-32 sm:h-32 bg-white flex items-center justify-center p-1">
                    <QrCode className="h-full w-full text-[#172033]" />
                  </div>
                  {!isLightTheme && (
                    <span className="text-[7.5px] font-mono font-black text-neutral-500 uppercase tracking-tighter mt-1 bg-neutral-100 px-1.5 py-0.5 rounded">
                      SAMPLE PREVIEW • NOT VALID
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Stub Footer: Gate Instructions */}
            <div className="relative z-10 w-full space-y-1">
              {isLightTheme && (
                <span className="text-[8.5px] font-black uppercase tracking-[0.08em] text-[#172033] block">
                  SINGLE ENTRY • NOT TRANSFERABLE
                </span>
              )}
              <span
                className="text-[10px] block font-semibold"
                style={{ color: isLightTheme ? "rgba(23,32,51,0.8)" : secondaryTextColor }}
              >
                {isCheckedIn ? "Verified Entry" : isRevoked ? "Pass Revoked" : "Present at venue desk"}
              </span>

              <span
                className="text-[10px] block font-mono font-bold truncate"
                style={{ color: isLightTheme ? "#172033" : textColor }}
              >
                {displayTicketNumber}
              </span>
            </div>
          </div>
        )}

        {/* Seamless Card Inline QR Badge when stub perforation is disabled */}
        {safeStub?.perforationPosition === "none" && (
          <div className="relative z-20 flex flex-col items-center justify-center p-5 sm:p-6 shrink-0">
            <div className="p-2.5 bg-white rounded-2xl border border-[#172033]/10 shadow-sm flex flex-col items-center justify-center">
              {(qr.type === "live" || qr.type === "static") && qr.qrDataUrl ? (
                <img
                  src={qr.qrDataUrl}
                  alt="Ticket QR Code"
                  className="w-24 h-24 sm:w-28 sm:h-28 object-contain"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 bg-white flex items-center justify-center p-1">
                  <QrCode className="h-full w-full text-[#172033]" />
                </div>
              )}
            </div>
            <span
              className="mt-2 text-[9.5px] font-mono font-bold truncate max-w-[120px]"
              style={{ color: isLightTheme ? "#172033" : textColor }}
            >
              {displayTicketNumber}
            </span>
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
