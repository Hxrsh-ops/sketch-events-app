"use client";

import React, { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
import { getAppEnv } from "@/lib/env";
import { QrCode, Award, ShieldCheck } from "lucide-react";
import { CertificateDesignData, CertificateElement } from "@/types/certificate-template";

export interface UnifiedCertificateCardProps {
  design: CertificateDesignData;
  certificate: {
    recipientName: string;
    eventTitle: string;
    certificateNumber: string;
    issuedAt: string;
    eventDate?: string;
  };
  showVariableKeys?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string) => void;
  interactive?: boolean;
  responsive?: boolean;
  className?: string;
}

export function UnifiedCertificateCard({
  design,
  certificate,
  showVariableKeys = false,
  selectedElementId,
  onSelectElement,
  interactive = false,
  responsive = false,
  className = "",
}: UnifiedCertificateCardProps) {
  const [bgFailed, setBgFailed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setBgFailed(false);
  }, [design.backgroundImage?.url]);

  useEffect(() => {
    const certNumber = certificate.certificateNumber || "SKETCH-CERT-SAMPLE";
    const baseUrl = (
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : getAppEnv().appUrl
    ).replace(/\/+$/, "");
    const verifyUrl = `${baseUrl}/certificates/verify/${encodeURIComponent(certNumber)}`;

    let isMounted = true;
    QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 256,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (isMounted) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error("Failed to generate QR data URL:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [certificate.certificateNumber]);

  const canvasWidth = design.canvas?.width || 842;
  const canvasHeight = design.canvas?.height || 595;

  useEffect(() => {
    if (!responsive || !outerRef.current) {
      setScale(1);
      return;
    }
    const updateScale = () => {
      const el = outerRef.current;
      if (!el) return;
      const availableW = el.clientWidth;
      if (availableW > 0 && availableW < canvasWidth) {
        setScale(Math.max(0.28, availableW / canvasWidth));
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
  }, [responsive, canvasWidth]);
  const bg = design.theme?.background || "#0D1117";
  const accent = design.theme?.accentColor || "#E2B857";
  const textColor = design.theme?.textColor || "#FFFFFF";
  const borderColor = design.theme?.borderColor || "#30363D";

  const hasBgImage = Boolean(design.backgroundImage?.url && !bgFailed);

  const displayDate = certificate.issuedAt
    ? new Date(certificate.issuedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "November 21, 2026";

  const getElementValue = (el: CertificateElement) => {
    if (showVariableKeys && el.bindingKey && el.bindingKey !== "custom") {
      return `{{${el.bindingKey}}}`;
    }
    switch (el.bindingKey) {
      case "recipient_name":
        if (typeof certificate.recipientName === "string") return certificate.recipientName;
        if (typeof el.sampleValue === "string") return el.sampleValue;
        if (typeof el.text === "string") return el.text;
        return "Participant Full Name";
      case "event_title":
        if (typeof certificate.eventTitle === "string") return certificate.eventTitle;
        if (typeof el.sampleValue === "string") return el.sampleValue;
        if (typeof el.text === "string") return el.text;
        return "Official Event Experience";
      case "certificate_number": {
        const num =
          typeof certificate.certificateNumber === "string"
            ? certificate.certificateNumber
            : typeof el.sampleValue === "string"
            ? el.sampleValue
            : typeof el.text === "string"
            ? el.text
            : "";
        if (!num) return "";
        return num.startsWith("ID:") ? num : `ID: ${num}`;
      }
      case "issue_date":
        if (typeof certificate.issuedAt === "string" && certificate.issuedAt) return displayDate;
        if (typeof el.sampleValue === "string") return el.sampleValue;
        if (typeof el.text === "string") return el.text;
        return displayDate;
      case "event_date":
        if (typeof certificate.eventDate === "string") return certificate.eventDate;
        if (typeof certificate.issuedAt === "string" && certificate.issuedAt) return displayDate;
        if (typeof el.sampleValue === "string") return el.sampleValue;
        if (typeof el.text === "string") return el.text;
        return displayDate;
      case "custom":
      default:
        return typeof el.text === "string" ? el.text : "";
    }
  };

  const getFontFamily = (font?: string) => {
    switch (font) {
      case "serif":
        return "Georgia, 'Times New Roman', serif";
      case "mono":
        return "ui-monospace, SFMono-Regular, Menlo, monospace";
      case "cinematic":
        return "Impact, 'Arial Black', sans-serif";
      case "script":
        return "'Brush Script MT', cursive, sans-serif";
      case "sans":
      default:
        return "inherit";
    }
  };

  const cardNode = (
    <div
      data-orientation={canvasWidth >= canvasHeight ? "landscape" : "portrait"}
      className={`unified-certificate-root relative select-none shrink-0 overflow-hidden rounded-2xl shadow-2xl transition-all ${className}`}
      style={{
        width: `${canvasWidth}px`,
        height: `${canvasHeight}px`,
        backgroundColor: bg,
        borderColor,
        ...(responsive && scale < 1
          ? {
              transform: `scale(${scale})`,
              transformOrigin: "top center",
            }
          : {}),
      }}
    >
      {/* Background Artwork Layer */}
      {hasBgImage && (
        <div
          className="absolute inset-0 pointer-events-none z-0 overflow-hidden"
          style={{
            backgroundImage: `url(${design.backgroundImage!.url})`,
            backgroundSize: design.backgroundImage!.fit || "contain",
            backgroundPosition: design.backgroundImage!.position || "center",
            backgroundRepeat: "no-repeat",
          }}
        >
          <img
            src={design.backgroundImage!.url}
            alt=""
            className="hidden"
            onError={() => setBgFailed(true)}
          />
          {/* Readability Contrast Overlay */}
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: design.backgroundImage!.overlayColor || "#000000",
              opacity: design.backgroundImage!.overlayOpacity ?? 0.2,
            }}
          />
        </div>
      )}

      {/* Decorative Border Frame (When no custom background or as watermark) */}
      <div
        className="absolute inset-5 rounded-xl pointer-events-none z-10 border-2"
        style={{ borderColor: accent, opacity: 0.6 }}
      />
      <div
        className="absolute inset-7 rounded-lg pointer-events-none z-10 border"
        style={{ borderColor, opacity: 0.4 }}
      />

      {/* Dynamic Elements Layer */}
      <div className="absolute inset-0 z-20">
        {(design.elements || []).map((el) => {
          if (el.isVisible === false) return null;

          const isSelected = interactive && el.id === selectedElementId;

          if (el.type === "mask") {
            return (
              <div
                key={el.id}
                onClick={interactive ? (e) => { e.stopPropagation(); onSelectElement?.(el.id); } : undefined}
                style={{
                  position: "absolute",
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  zIndex: el.zIndex || 1,
                  backgroundColor: el.backgroundColor || el.color || "#FFFFFF",
                  borderRadius: `${el.borderRadius || 0}px`,
                  opacity: el.opacity ?? 1,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: "center center",
                }}
                className={`transition-all ${interactive ? "cursor-move" : ""} ${
                  isSelected
                    ? "ring-2 ring-amber-500 ring-offset-2 ring-offset-neutral-900"
                    : interactive
                    ? "hover:ring-1 hover:ring-amber-500/40"
                    : ""
                }`}
              />
            );
          }

          if (el.type === "qr") {
            return (
              <div
                key={el.id}
                onClick={interactive ? (e) => { e.stopPropagation(); onSelectElement?.(el.id); } : undefined}
                style={{
                  position: "absolute",
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  zIndex: el.zIndex || 2,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: "center center",
                }}
                className={`flex items-center justify-center bg-white p-2 rounded-xl shadow-lg border border-neutral-200 overflow-hidden ${
                  interactive ? "cursor-move" : ""
                } ${isSelected ? "ring-2 ring-amber-500 ring-offset-2 ring-offset-neutral-900" : ""}`}
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Certificate Verification QR Code"
                    className="h-full w-full object-contain pointer-events-none select-none"
                  />
                ) : (
                  <QrCode className="h-full w-full text-neutral-900" />
                )}
              </div>
            );
          }

          const value = getElementValue(el);

          return (
            <div
              key={el.id}
              onClick={interactive ? (e) => { e.stopPropagation(); onSelectElement?.(el.id); } : undefined}
              style={{
                position: "absolute",
                left: `${el.x}px`,
                top: `${el.y}px`,
                width: `${el.width}px`,
                height: `${el.height}px`,
                zIndex: el.zIndex || 2,
                color: el.color || textColor,
                fontSize: `${el.fontSize || 14}px`,
                fontWeight: el.fontWeight || "normal",
                fontFamily: getFontFamily(el.fontFamily),
                textAlign: el.alignment || "center",
                letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
                lineHeight: el.lineHeight ? `${el.lineHeight}` : undefined,
                backgroundColor: el.backgroundColor,
                borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                transformOrigin: "center center",
                display: "flex",
                alignItems: "center",
                justifyContent:
                  el.alignment === "left"
                    ? "flex-start"
                    : el.alignment === "right"
                    ? "flex-end"
                    : "center",
              }}
              className={`transition-all ${interactive ? "cursor-move select-none" : ""} ${
                isSelected
                  ? "ring-2 ring-amber-500 ring-offset-2 ring-offset-neutral-900 rounded bg-amber-500/10"
                  : interactive
                  ? "hover:ring-1 hover:ring-amber-500/40 rounded"
                  : ""
              }`}
            >
              <span className="truncate w-full">{value}</span>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (!responsive) {
    return cardNode;
  }

  return (
    <div
      ref={outerRef}
      className="w-full flex justify-center overflow-hidden"
      style={scale < 1 ? { height: `${Math.round(canvasHeight * scale)}px` } : undefined}
    >
      {cardNode}
    </div>
  );
}
