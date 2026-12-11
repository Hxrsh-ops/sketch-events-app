"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  CalendarDays,
  Users,
  UserCheck,
  GitBranch,
  QrCode,
  FileBadge,
  Mail,
  Sliders,
  BarChart3,
  Download,
  ShieldCheck,
  Settings,
  Plus,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { MemphisBrandStarburst, SidebarMemphisFooter } from "@/components/theme/memphis-ui";
import { useAuth } from "@/lib/auth/auth-context";
import { getRequiredPermissionForPath } from "@/lib/auth/permissions";
import { getAppEnv } from "@/lib/env";

export interface SidebarActiveEvent {
  id: string;
  title: string;
  lifecycle: string;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

// Core Primary Modules as requested in Section 3
const CORE_MODULES: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutGrid },
  { label: "Events", href: "/events", icon: CalendarDays },
  { label: "Ticket Studio", href: "/studio", icon: Sliders },
  { label: "Participants", href: "/participants", icon: Users },
  { label: "Teams", href: "/teams", icon: UserCheck },
  { label: "Rounds & Stages", href: "/rounds", icon: GitBranch },
  { label: "Attendance", href: "/attendance", icon: QrCode },
  { label: "Certificates", href: "/certificates", icon: FileBadge },
  { label: "Communications", href: "/communications", icon: Mail },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Exports", href: "/exports", icon: Download },
  { label: "Audit & Records", href: "/audit", icon: ShieldCheck },
  { label: "Settings", href: "/settings", icon: Settings },
];

interface SidebarProps {
  className?: string;
  onNavigate?: () => void;
  eventCount?: number | null;
  activeEvent?: SidebarActiveEvent | null;
  eventLoadError?: boolean;
  isPreview?: boolean;
}

export function Sidebar({
  className,
  onNavigate,
  eventCount: initialEventCount,
  activeEvent,
  eventLoadError = false,
  isPreview: propIsPreview,
}: SidebarProps) {
  const pathname = usePathname();
  const { can } = useAuth();
  const isPreview = propIsPreview !== undefined ? propIsPreview : (getAppEnv().mode === "preview");

  const [dynamicCount, setDynamicCount] = useState<number | null>(
    initialEventCount !== undefined ? initialEventCount : null
  );

  useEffect(() => {
    if (initialEventCount !== undefined) {
      setDynamicCount(initialEventCount);
    }
  }, [initialEventCount]);

  useEffect(() => {
    let isMounted = true;
    const fetchCount = async () => {
      try {
        const res = await fetch("/api/events/count");
        if (res.ok) {
          const data = await res.json();
          if (isMounted && typeof data.count === "number") {
            setDynamicCount(data.count);
          }
        }
      } catch {
        // Silently preserve current state without throwing in UI
      }
    };

    if (initialEventCount === undefined) {
      fetchCount();
    }

    const handleUpdate = () => {
      fetchCount();
    };

    window.addEventListener("sketch:events-changed", handleUpdate);
    window.addEventListener("sketch_store_updated", handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener("sketch:events-changed", handleUpdate);
      window.removeEventListener("sketch_store_updated", handleUpdate);
    };
  }, [initialEventCount]);

  const getBadgeForItem = (href: string): string | undefined => {
    if (href === "/events") {
      if (dynamicCount !== null && dynamicCount !== undefined) {
        return String(dynamicCount);
      }
      if (isPreview) {
        return "2";
      }
      return undefined;
    }
    return undefined;
  };

  const isItemVisible = (href: string) => {
    const requiredPermission = getRequiredPermissionForPath(href);
    if (!requiredPermission) return true;
    return can(requiredPermission);
  };

  const isItemActive = (href: string) => {
    if (!pathname) return false;
    if (href === "/") {
      return pathname === "/";
    }
    return pathname.startsWith(href);
  };

  return (
    <aside
      className={cn(
        "flex flex-col h-full lg:h-screen lg:sticky lg:top-0 bg-[#FFFDF7] border-r border-[#E8E1D1] pt-4 pb-0 px-3.5 select-none w-[256px] shrink-0 overflow-hidden transition-colors duration-150",
        className
      )}
    >
      {/* Top Fixed Brand + Workspace Switcher + Create Event */}
      <div className="flex flex-col space-y-2.5 pb-2.5 shrink-0">
        {/* Top Brand Header: Coral 8-Petal Starburst + SketchHUB */}
        <div className="px-1.5 pt-0.5">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex items-center gap-2.5 group transition-opacity hover:opacity-90"
          >
            <MemphisBrandStarburst size={30} />
            <div className="flex flex-col">
              <span className="font-black text-[18px] text-[#172033] tracking-tight leading-none">
                SketchHUB
              </span>
              <span className="text-[9.5px] font-bold text-[#5C6475] tracking-[0.11em] uppercase mt-1">
                Event Operations
              </span>
            </div>
          </Link>
        </div>

        {/* Active Event Status & Workspace Switcher Pill */}
        <div className="px-0.5">
          <Link
            href={activeEvent ? `/events/${activeEvent.id}` : "/events"}
            prefetch={true}
            onClick={onNavigate}
            className="flex items-center justify-between px-3 py-2 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-xs shadow-none hover:border-[#C9C0AC] hover:bg-[#FAF4E6] transition-colors"
            title={activeEvent ? activeEvent.title : "Workspace Events"}
          >
            <div className="flex items-center gap-2.5 overflow-hidden pr-2">
              <Layers className="h-4 w-4 stroke-[2] text-[#172033] shrink-0" />
              <span
                className={cn(
                  "w-2 h-2 rounded-full shrink-0",
                  eventLoadError
                    ? "bg-[#F04438]"
                    : activeEvent
                    ? "bg-[#22A06B]"
                    : dynamicCount !== null && dynamicCount > 0
                    ? "bg-[#22A06B]"
                    : "bg-[#9CA3AF]"
                )}
              />
              {eventLoadError ? (
                <span className="truncate text-[12px] font-bold text-[#B91C1C]">
                  Events Unavailable
                </span>
              ) : activeEvent ? (
                <span className="truncate text-[13px] font-bold text-[#172033]">
                  {activeEvent.title}
                </span>
              ) : (
                <span className="truncate text-[13px] font-bold text-[#172033]">
                  {dynamicCount === 0 ? "No active events" : "Workspace Events"}
                </span>
              )}
            </div>
            {dynamicCount !== null && (
              <span className="text-[11px] font-bold text-[#5C6475] tabular-nums">
                {dynamicCount}
              </span>
            )}
          </Link>
        </div>

        {/* Primary Action: + Create Event (Sunburst Yellow) */}
        <div className="px-0.5">
          <Link
            href="/events/new"
            prefetch={true}
            onClick={onNavigate}
            className={cn(
              buttonVariants({ variant: "default" }),
              "w-full h-9 rounded-xl font-bold gap-2 text-[13px] justify-center bg-[#FFD600] text-[#172033] hover:bg-[#F2CB00] active:bg-[#E5C000] border border-[#E5C200] shadow-none active:scale-[0.99] transition-all duration-150 px-4"
            )}
          >
            <Plus className="h-4 w-4 stroke-[2.5] text-[#172033] shrink-0" />
            <span>Create Event</span>
          </Link>
        </div>
      </div>

      {/* Scrollable Middle Navigation Core Modules */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col space-y-1 pt-1 pb-2">
        <div className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5C6475] shrink-0">
          Platform Modules
        </div>
        <nav className="flex flex-col space-y-0.5" aria-label="Platform modules">
          {CORE_MODULES.filter((item) => isItemVisible(item.href)).map((item) => {
            const active = isItemActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={onNavigate}
                className={cn(
                  "group flex items-center justify-between px-3 py-1.5 rounded-xl text-[13px] transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30",
                  active
                    ? "bg-[#FFD600] text-[#172033] font-bold shadow-none"
                    : "text-[#172033]/85 font-medium hover:text-[#172033] hover:bg-[#F4EDE0]"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={cn(
                      "w-4 h-4 shrink-0 transition-colors stroke-[2]",
                      active
                        ? "text-[#172033]"
                        : "text-[#5C6475] group-hover:text-[#172033]"
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {(() => {
                  const badge = item.badge ?? getBadgeForItem(item.href);
                  if (badge === undefined || badge === null) return null;
                  return (
                    <span
                      data-testid={`sidebar-badge-${item.label.toLowerCase()}`}
                      title={isPreview ? "Preview event count" : "Authoritative event count"}
                      className={cn(
                        "text-[11px] min-w-[22px] text-center px-1.5 py-0.5 rounded-full font-bold tabular-nums shrink-0",
                        active
                          ? "bg-[#172033]/15 text-[#172033]"
                          : "bg-[#EFE8D8] text-[#172033]"
                      )}
                    >
                      {badge}
                    </span>
                  );
                })()}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Memphis Brand Footer (SRM RMP SKETCH CLUB) — Lifted with clean bottom breathing room */}
      <SidebarMemphisFooter className="shrink-0" />
    </aside>
  );
}
