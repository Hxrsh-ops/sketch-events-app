"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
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
  ArrowUpRight,
  Database,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SidebarMemphisFooter } from "@/components/theme/memphis-ui";
import { useAuth } from "@/lib/auth/auth-context";
import { getRequiredPermissionForPath } from "@/lib/auth/permissions";
import { getAppEnv } from "@/lib/env";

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
  isPreview?: boolean;
}

export function Sidebar({
  className,
  onNavigate,
  eventCount: initialEventCount,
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
        "flex flex-col h-screen sticky top-0 bg-[#FFFDF7] border-r border-[#EAE2D3] pt-5 pb-3 px-3.5 select-none w-[256px] shrink-0 justify-between overflow-y-auto transition-colors duration-150",
        className
      )}
    >
      <div className="flex flex-col space-y-3.5">
        {/* Top Brand Header */}
        <div className="px-1.5 pt-0.5">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex items-center gap-2.5 group transition-opacity hover:opacity-90"
          >
            <div className="relative h-9 w-9 rounded-xl overflow-hidden bg-[#172033] flex items-center justify-center shrink-0 p-1.5 shadow-xs">
              <Image
                src="/sketch-logo.png"
                alt="SketchHUB Logo"
                width={24}
                height={24}
                className="object-contain h-full w-full"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-[16px] text-[#172033] tracking-tight leading-none">
                SketchHUB
              </span>
              <span className="text-[9.5px] font-bold text-[#5B6475] tracking-[0.1em] uppercase mt-1">
                Event Operations
              </span>
            </div>
          </Link>
        </div>

        {/* Active Event Workspace Pill */}
        <div className="px-0.5">
          <Link
            href="/events"
            prefetch={true}
            onClick={onNavigate}
            className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-[#E6DEC8] bg-white text-xs shadow-[0_1px_2px_rgba(23,32,51,0.03)] hover:border-[#D4C9AC] transition-colors"
          >
            <div className="flex items-center gap-2 overflow-hidden pr-2">
              <span
                className={cn(
                  "w-2 h-2 rounded-full shrink-0",
                  dynamicCount !== null && dynamicCount > 0 ? "bg-[#43A66B]" : "bg-[#94A3B8]"
                )}
              />
              <span
                className="truncate text-[12.5px] font-bold text-[#172033]"
                title="Workspace Events"
              >
                {dynamicCount !== null
                  ? `Workspace Events`
                  : "Workspace Events"}
              </span>
            </div>
            {dynamicCount !== null && (
              <span className="text-[11px] font-bold text-[#5B6475] tabular-nums">
                {dynamicCount}
              </span>
            )}
          </Link>
        </div>

        {/* Primary Action: + Create Event (Sunburst Yellow) */}
        <div className="px-0.5">
          <Link href="/events/new" prefetch={true} onClick={onNavigate} className="block">
            <Button
              variant="default"
              className="w-full h-10 rounded-xl font-bold gap-2 text-[13px] justify-center bg-[#FFD600] text-[#172033] hover:bg-[#F2CB00] active:bg-[#E5C000] border border-[#E5C200] shadow-[0_1px_2px_rgba(23,32,51,0.06)] active:scale-[0.99] transition-all duration-150 px-4"
            >
              <Plus className="h-4 w-4 stroke-[2.5] text-[#172033] shrink-0" />
              <span>Create Event</span>
            </Button>
          </Link>
        </div>

        {/* Navigation Core Modules */}
        <div className="flex flex-col space-y-1 pt-1.5">
          <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A8394]">
            Platform Modules
          </div>
          <nav className="flex flex-col space-y-0.5">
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
                    "group flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30",
                    active
                      ? "bg-[#FFD600] text-[#172033] font-bold shadow-[0_1px_3px_rgba(23,32,51,0.06)]"
                      : "text-[#334155] font-medium hover:text-[#172033] hover:bg-[#F5EFE0]/80"
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        "w-4 h-4 shrink-0 transition-colors stroke-[2]",
                        active
                          ? "text-[#172033]"
                          : "text-[#5B6475] group-hover:text-[#172033]"
                      )}
                    />
                    <span>{item.label}</span>
                  </div>
                  {(() => {
                    const badge = item.badge ?? getBadgeForItem(item.href);
                    if (badge === undefined || badge === null) return null;
                    return (
                      <span
                        data-testid={`sidebar-badge-${item.label.toLowerCase()}`}
                        title={isPreview ? "Preview event count" : "Authoritative event count"}
                        className={cn(
                          "text-[11px] min-w-[22px] text-center px-1.5 py-0.5 rounded-full font-bold tabular-nums",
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
      </div>

      {/* Bottom Memphis Brand Footer (SRM RMP SKETCH CLUB) */}
      <SidebarMemphisFooter />
    </aside>
  );
}
