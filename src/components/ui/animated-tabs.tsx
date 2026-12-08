"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

interface AnimatedTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  layoutId?: string;
  activeTone?: "yellow" | "ink";
}

export function AnimatedTabs({
  tabs,
  activeTab,
  onChange,
  className,
  layoutId = "activeTabIndicator",
  activeTone = "yellow",
}: AnimatedTabsProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center gap-2 select-none",
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;

        let displayLabel = tab.label;
        let displayCount = tab.count;

        if (displayCount === undefined) {
          const match = tab.label.match(/^(.*?)\s*\(([0-9]+)\)$/);
          if (match) {
            displayLabel = match[1];
            displayCount = parseInt(match[2], 10);
          }
        }

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative z-10 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30",
              isActive
                ? activeTone === "ink"
                  ? "text-[#FFFDF7] font-bold border border-transparent"
                  : "text-[#172033] font-bold border border-transparent"
                : "bg-[#FFFDF7] border border-[#DDD6C5] text-[#172033] font-semibold hover:border-[#C9C0AC] hover:bg-[#FAF4E6]"
            )}
          >
            {isActive && (
              <motion.div
                layoutId={layoutId}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 450, damping: 35 }
                }
                className={cn(
                  "absolute -inset-px z-[-1] rounded-full shadow-none",
                  activeTone === "ink"
                    ? "bg-[#172033] border border-[#172033]"
                    : "bg-[#FFD600] border border-[#E5C200]"
                )}
              />
            )}
            {Icon && <Icon className="h-3.5 w-3.5 stroke-[2] shrink-0" />}
            <span>{displayLabel}</span>
            {displayCount !== undefined && (
              <span
                className={cn(
                  "inline-flex items-center justify-center rounded-full min-w-[20px] px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                  isActive
                    ? activeTone === "ink"
                      ? "bg-white/20 text-[#FFFDF7]"
                      : "bg-[#172033]/15 text-[#172033]"
                    : "bg-[#EFE8D8] text-[#5C6475]"
                )}
              >
                {displayCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
