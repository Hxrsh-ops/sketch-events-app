"use client";

import React from "react";
import { SnapGuide } from "./snap-engine";

interface SnapGuidesOverlayProps {
  canvasWidth: number;
  canvasHeight: number;
  guides: SnapGuide[];
  showSafeZones?: boolean;
  safeMargin?: number;
  qrSafeZone?: { x: number; y: number; width: number; height: number; label?: string } | null;
}

export function SnapGuidesOverlay({
  canvasWidth,
  canvasHeight,
  guides,
  showSafeZones = false,
  safeMargin = 28,
  qrSafeZone = null,
}: SnapGuidesOverlayProps) {
  if (!showSafeZones && guides.length === 0) return null;

  return (
    <svg
      width={canvasWidth}
      height={canvasHeight}
      viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
      className="pointer-events-none absolute inset-0 z-50"
      aria-hidden="true"
    >
      {/* Print Bleed / Safe Margin Guides */}
      {showSafeZones && (
        <g>
          <rect
            x={safeMargin}
            y={safeMargin}
            width={canvasWidth - safeMargin * 2}
            height={canvasHeight - safeMargin * 2}
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeDasharray="5 5"
            rx="6"
          />
          {qrSafeZone && (
            <g>
              <rect
                x={qrSafeZone.x}
                y={qrSafeZone.y}
                width={qrSafeZone.width}
                height={qrSafeZone.height}
                fill="#F59E0B"
                fillOpacity="0.06"
                stroke="#F59E0B"
                strokeOpacity="0.65"
                strokeWidth="1.25"
                strokeDasharray="4 4"
                rx="8"
              />
              <text
                x={qrSafeZone.x + qrSafeZone.width / 2}
                y={qrSafeZone.y + 14}
                textAnchor="middle"
                fill="#F59E0B"
                fontSize="9"
                fontFamily="monospace"
                fontWeight="700"
              >
                {qrSafeZone.label || "QR SAFE ZONE"}
              </text>
            </g>
          )}
        </g>
      )}

      {/* Active Magnetic Smart Snap Guides */}
      {guides.map((g, idx) => {
        const stroke =
          g.kind === "center" ? "#EC4899" : g.kind === "margin" ? "#38BDF8" : "#F43F5E";
        return g.orientation === "v" ? (
          <line
            key={`v-${idx}-${g.position}`}
            x1={g.position}
            y1={g.start}
            x2={g.position}
            y2={g.end}
            stroke={stroke}
            strokeWidth="1.25"
            strokeDasharray={g.kind === "center" ? "none" : "4 3"}
          />
        ) : (
          <line
            key={`h-${idx}-${g.position}`}
            x1={g.start}
            y1={g.position}
            x2={g.end}
            y2={g.position}
            stroke={stroke}
            strokeWidth="1.25"
            strokeDasharray={g.kind === "center" ? "none" : "4 3"}
          />
        );
      })}
    </svg>
  );
}
