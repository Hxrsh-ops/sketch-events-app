"use client";

import React from "react";
import {
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  ArrowUp,
  ArrowDown,
  Copy,
  Lock,
  Unlock,
  Trash2,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { AlignmentAction } from "./snap-engine";
import { ContrastReport } from "./contrast-guard";

interface FloatingAlignBarProps {
  elementLabel: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  isLocked: boolean;
  contrast?: ContrastReport | null;
  onAlign: (action: AlignmentAction) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onToggleLock: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onAutoFixContrast?: (suggestedHex: string) => void;
}

export function FloatingAlignBar({
  elementLabel,
  x,
  y,
  width,
  height,
  isLocked,
  contrast,
  onAlign,
  onBringForward,
  onSendBackward,
  onToggleLock,
  onDuplicate,
  onDelete,
  onAutoFixContrast,
}: FloatingAlignBarProps) {
  const btnCls =
    "h-7 w-7 rounded-md flex items-center justify-center text-[#5A606B] dark:text-[#A6ADB5] hover:bg-[#F3F4F6] dark:hover:bg-[#252A33] hover:text-[#111315] dark:hover:text-white transition-colors disabled:opacity-40";

  return (
    <div
      role="toolbar"
      aria-label="Element alignment and layer controls"
      className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E2E5EA] dark:border-[#2C313A] bg-white/95 dark:bg-[#171A20]/95 backdrop-blur-md px-2 py-1 shadow-md text-[11px]"
    >
      <span className="px-1.5 font-semibold text-[#111315] dark:text-[#F1F2F3] max-w-[120px] truncate">
        {elementLabel}
      </span>

      <span className="hidden sm:inline-block font-mono text-[10px] text-[#6B7280] dark:text-[#9CA3AF] px-1.5 border-l border-[#E5E7EB] dark:border-[#2A303B]">
        {Math.round(x)},{Math.round(y)}
        {width && height ? ` · ${Math.round(width)}×${Math.round(height)}` : ""}
      </span>

      <div className="h-4 w-px bg-[#E5E7EB] dark:bg-[#2A303B] mx-0.5" />

      {/* Horizontal Alignment */}
      <button type="button" onClick={() => onAlign("left")} disabled={isLocked} className={btnCls} title="Align Left" aria-label="Align Left">
        <AlignHorizontalJustifyStart className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={() => onAlign("center-h")} disabled={isLocked} className={btnCls} title="Align Center Horizontally" aria-label="Align Center Horizontally">
        <AlignHorizontalJustifyCenter className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={() => onAlign("right")} disabled={isLocked} className={btnCls} title="Align Right" aria-label="Align Right">
        <AlignHorizontalJustifyEnd className="h-3.5 w-3.5" />
      </button>

      {/* Vertical Alignment */}
      <button type="button" onClick={() => onAlign("top")} disabled={isLocked} className={btnCls} title="Align Top" aria-label="Align Top">
        <AlignVerticalJustifyStart className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={() => onAlign("center-v")} disabled={isLocked} className={btnCls} title="Align Middle Vertically" aria-label="Align Middle Vertically">
        <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={() => onAlign("bottom")} disabled={isLocked} className={btnCls} title="Align Bottom" aria-label="Align Bottom">
        <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
      </button>

      <div className="h-4 w-px bg-[#E5E7EB] dark:bg-[#2A303B] mx-0.5" />

      {/* Z-Order & Quick Actions */}
      <button type="button" onClick={onBringForward} className={btnCls} title="Bring Forward" aria-label="Bring Forward">
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onSendBackward} className={btnCls} title="Send Backward" aria-label="Send Backward">
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={onToggleLock} className={btnCls} title={isLocked ? "Unlock layer" : "Lock layer"} aria-label={isLocked ? "Unlock layer" : "Lock layer"}>
        {isLocked ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <Unlock className="h-3.5 w-3.5" />}
      </button>
      <button type="button" onClick={onDuplicate} className={btnCls} title="Duplicate (Ctrl+D)" aria-label="Duplicate layer">
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        disabled={isLocked}
        className="h-7 w-7 rounded-md flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-40"
        title="Delete (Del)"
        aria-label="Delete layer"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>

      {/* Live WCAG Contrast Guard Pill */}
      {contrast && contrast.level === "LOW" && onAutoFixContrast && (
        <>
          <div className="h-4 w-px bg-[#E5E7EB] dark:bg-[#2A303B] mx-0.5" />
          <button
            type="button"
            onClick={() => onAutoFixContrast(contrast.suggestedColor)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            title={`Contrast ratio ${contrast.ratio}:1 is below WCAG AA (4.5:1). Click to switch text to ${contrast.suggestedColor}.`}
          >
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>{contrast.ratio}:1</span>
            <Sparkles className="h-2.5 w-2.5 shrink-0" />
            <span>Fix</span>
          </button>
        </>
      )}
    </div>
  );
}
