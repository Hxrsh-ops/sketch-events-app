"use client";

import React, { useState, useEffect } from "react";
import QRCode from "qrcode";
import {
  Sun,
  Printer,
  ShieldCheck,
  Check,
  Copy,
  Download,
} from "lucide-react";
import { LiveTicketData } from "@/types";
import { UnifiedTicketCard } from "@/components/ticket/unified-ticket-card";
import { TicketDesignData } from "@/lib/validations/ticket-schemas";
import { generateUnifiedTicketSvg } from "@/lib/ticket/ticket-renderer";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";

interface LiveTicketClientProps {
  ticket: LiveTicketData;
  bearerToken: string;
}

const DEFAULT_TICKET_DESIGN: TicketDesignData = {
  layout: "cinematic-horizontal",
  canvas: { width: 800, height: 380, unit: "px" },
  theme: {
    background: "#111315",
    surface: "#181B1E",
    accent: "#E2B857",
    textColor: "#F3F4F6",
    secondaryTextColor: "#9CA3AF",
    borderColor: "#2C3136",
    fontFamily: "cinematic",
  },
  stub: {
    perforationPosition: "right",
    stubWidth: 240,
    badgeText: "GENERAL ADMISSION",
    showPerforationDots: true,
  },
  qr: {
    size: 180,
    label: "SCAN TO VERIFY",
    rotating: false,
    refreshIntervalSec: 0,
  },
  elements: [],
};

export default function LiveTicketClient({ ticket, bearerToken }: LiveTicketClientProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isLoadingQr, setIsLoadingQr] = useState<boolean>(true);
  const [qrError, setQrError] = useState<string | null>(null);
  const [maxBrightnessMode, setMaxBrightnessMode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isDownloadingSvg, setIsDownloadingSvg] = useState<boolean>(false);

  const canonicalQrPayload = ticket.qrCredentialId || ticket.ticketNumber || bearerToken;

  // Generate permanent, static QR code matching Dashboard & Gmail canonical credential
  useEffect(() => {
    let isMounted = true;

    QRCode.toDataURL(canonicalQrPayload, {
      margin: 1,
      width: 260,
      color: { dark: "#17191C", light: "#FFFFFF" },
    })
      .then((url) => {
        if (isMounted) {
          setQrDataUrl(url);
          setIsLoadingQr(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setQrError("Could not render admission QR code.");
          setIsLoadingQr(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [canonicalQrPayload]);

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  const resolvedDesign: TicketDesignData = ticket.templateDesign || DEFAULT_TICKET_DESIGN;

  const handleDownloadSvg = async () => {
    setIsDownloadingSvg(true);
    try {
      const svg = await generateUnifiedTicketSvg({
        design: resolvedDesign,
        event: {
          title: ticket.eventTitle,
          category: ticket.venueMode?.toUpperCase(),
          venue: ticket.venue,
          venueMode: ticket.venueMode,
          startDate: ticket.startDate,
        },
        attendee: {
          name: ticket.attendeeName,
          ticketNumber: ticket.ticketNumber,
          teamName: ticket.teamName,
        },
        qrPayload: canonicalQrPayload,
      });

      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ticket.ticketNumber || "ticket"}_pass.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download SVG pass:", err);
    } finally {
      setIsDownloadingSvg(false);
    }
  };

  const isCheckedIn = ticket.attendanceStatus === "checked_in";
  const isRevoked = ticket.ticketStatus === "revoked";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-4 sm:p-6 transition-colors duration-200 flex flex-col items-center justify-center ${
        maxBrightnessMode
          ? "bg-white border-neutral-300 text-black"
          : "bg-[#FFFDF7] border-[#DDD6C5] text-[#172033]"
      }`}
    >
      {!maxBrightnessMode && <MemphisCornerAccent variant="sunburst" className="h-12 w-12 print:hidden" />}

      <div className="relative z-10 max-w-[840px] w-full space-y-5">
        {/* Top Utility Bar (Hidden when printing) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E8E1D1] text-xs print:hidden">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center rounded-full bg-[#FFD600] border border-[#E5C200] px-2.5 py-0.5 text-[10px] font-black tracking-wider text-[#172033] uppercase">
              Verified Pass
            </span>
            <span className="text-[#5C6475] font-semibold">
              {ticket.eventTitle}
            </span>
            {!isCheckedIn && !isRevoked && ticket.ticketStatus !== "cancelled" && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#DCFCE7] text-[#166534] border border-[#22A06B]/30">
                Confirmed · Ready for Check-in
              </span>
            )}
            {isCheckedIn && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#22A06B] text-[#FFFDF7]">
                Checked In
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={isDownloadingSvg}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              title="Download Ticket SVG"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isDownloadingSvg ? "Exporting..." : "Download SVG"}</span>
            </button>

            <button
              type="button"
              onClick={() => setMaxBrightnessMode(!maxBrightnessMode)}
              className={`min-h-[40px] px-3.5 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                maxBrightnessMode
                  ? "bg-[#FFD600] border-[#E5C200] text-[#172033]"
                  : "bg-[#FFF9EF] border-[#DDD6C5] text-[#172033] hover:bg-[#FAF4E6]"
              }`}
              title="Boost contrast for terminal camera scanning"
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{maxBrightnessMode ? "High Contrast On" : "Boost Contrast"}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#DDD6C5] bg-[#FFF9EF] text-[#172033] hover:bg-[#FAF4E6] text-xs font-bold flex items-center gap-1.5 transition-colors"
              title="Print Landscape Pass"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Print Pass</span>
            </button>
          </div>
        </div>

        {/* Central High-Fidelity Ticket Pass */}
        <div className="w-full flex justify-center py-1">
          <UnifiedTicketCard
            responsive={true}
            design={resolvedDesign}
            event={{
              title: ticket.eventTitle,
              category: ticket.venueMode?.toUpperCase(),
              venue: ticket.venue,
              venueMode: ticket.venueMode,
              startDate: ticket.startDate,
            }}
            attendee={{
              name: ticket.attendeeName,
              ticketNumber: ticket.ticketNumber,
              teamName: ticket.teamName,
              ticketStatus: ticket.ticketStatus,
              attendanceStatus: ticket.attendanceStatus,
            }}
            qr={{
              type: "static",
              qrDataUrl: qrDataUrl,
              isLoading: isLoadingQr,
              error: qrError,
            }}
          />
        </div>

        {/* Official Gate Admission Banner */}
        {!isCheckedIn && !isRevoked && (
          <div className="p-4 rounded-2xl bg-[#FFF9EF] border border-[#DDD6C5] flex items-start gap-3 text-xs text-[#5C6475] print:hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="leading-relaxed text-[11.5px]">
              <strong className="text-[#172033] font-extrabold block mb-0.5">
                Verified Official Admission Pass
              </strong>
              Your admission QR code is linked to pass ID{" "}
              <strong className="text-[#172033] font-mono bg-[#FFFDF7] border border-[#DDD6C5] px-1.5 py-0.5 rounded">
                {ticket.ticketNumber}
              </strong>
              . Present this screen or a printed copy directly at the admission desk for express check-in.
            </div>
          </div>
        )}

        {/* Footer Actions (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6475] pt-2 border-t border-[#E8E1D1] print:hidden">
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-[#DDD6C5] bg-[#FFF9EF] px-3.5 font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-[#22A06B]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#5C6475]" />
            )}
            <span>{copiedLink ? "Link Copied!" : "Copy Pass Link"}</span>
          </button>

          <span className="font-bold text-[#172033]/75 text-[11px] uppercase tracking-wider">
            SKETCHHUB Campus Operations
          </span>
        </div>
      </div>
    </div>
  );
}
