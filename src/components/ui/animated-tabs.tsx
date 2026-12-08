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
}

export function AnimatedTabs({
  tabs,
  activeTab,
  onChange,
  className,
  layoutId = "activeTabIndicator",
}: AnimatedTabsProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E6DEC8] bg-white p-1 select-none shadow-[0_1px_2px_rgba(23,32,51,0.03)]",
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
              "relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30",
              isActive
                ? "text-[#172033] font-bold"
                : "text-[#5B6475] font-semibold hover:text-[#172033] hover:bg-[#FAF5E8]"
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
                className="absolute inset-0 z-[-1] rounded-full bg-[#FFD600] border border-[#E5C200] shadow-[0_1px_2px_rgba(23,32,51,0.06)]"
              />
            )}
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
            <span>{displayLabel}</span>
            {displayCount !== undefined && (
              <span
                className={cn(
                  "ml-0.5 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none",
                  isActive
                    ? "bg-[#172033]/12 text-[#172033]"
                    : "bg-[#F3EDE0] text-[#5B6475]"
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
