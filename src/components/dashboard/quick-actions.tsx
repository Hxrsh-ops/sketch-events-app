"use client";

import Link from "next/link";
import { PlusCircle, Users, QrCode, ScrollText, ArrowUpRight } from "lucide-react";

interface QuickActionItem {
  label: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconTone: string;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    label: "Create Event",
    description: "Launch new event & registration form",
    href: "/events/new",
    icon: PlusCircle,
    iconTone: "bg-[#FEF08A] text-[#854D0E]",
  },
  {
    label: "Participants",
    description: "Attendee roster, teams & status",
    href: "/participants",
    icon: Users,
    iconTone: "bg-[#EDE9FE] text-[#4C1D95]",
  },
  {
    label: "Check-in",
    description: "Camera QR verification & manual desk",
    href: "/attendance",
    icon: QrCode,
    iconTone: "bg-[#DCFCE7] text-[#166534]",
  },
  {
    label: "Audit Logs",
    description: "Immutable compliance & security logs",
    href: "/audit",
    icon: ScrollText,
    iconTone: "bg-[#DBEAFE] text-[#1E40AF]",
  },
];

export function QuickActions() {
  return (
    <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-5 shadow-none">
      <div className="flex items-center justify-between mb-3 sm:mb-3.5">
        <h3 className="text-xs font-extrabold tracking-[0.08em] uppercase text-[#172033]">
          Quick Actions
        </h3>
        <span className="text-[10.5px] font-semibold text-[#5C6475]">
          Operations Shortcuts
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.label}
              href={action.href}
              className="group flex flex-col justify-between rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2.5 sm:p-3 text-left transition-colors hover:bg-[#F7F1E3] hover:border-[#C9C0AC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30 min-w-0"
            >
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${action.iconTone}`}
                  >
                    <Icon className="h-3.5 w-3.5 stroke-[2]" />
                  </span>
                  <span className="text-[11.5px] sm:text-xs font-bold text-[#172033] truncate">
                    {action.label}
                  </span>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 stroke-[2] text-[#5C6475] group-hover:text-[#172033] transition-colors" />
              </div>
              <p className="mt-1.5 text-[10.5px] sm:text-[11px] font-medium text-[#5C6475] line-clamp-1">
                {action.description}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
