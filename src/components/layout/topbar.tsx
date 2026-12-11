"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  Bell,
  Mail,
  Menu,
  Command,
  LogOut,
  Settings,
  ChevronDown,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MemphisBrandStarburst } from "@/components/theme/memphis-ui";
import { useAuth } from "@/lib/auth/auth-context";
import { GlobalSearchDialog } from "@/components/layout/global-search-dialog";
import { AdminUser } from "@/types";
import { isPreviewMode } from "@/lib/env";
import { cn } from "@/lib/utils";

const DEFAULT_ADMIN_FALLBACK: AdminUser = {
  id: "admin",
  name: "Administrator",
  email: "admin@sketchhub.internal",
  role: "event_manager",
};

export interface OperationalAlertItem {
  id: string;
  title: string;
  description: string;
  href: string;
  severity: "info" | "warning" | "danger";
}

interface TopbarProps {
  onOpenMobileMenu?: () => void;
  operationalAlerts?: OperationalAlertItem[];
  alertsError?: boolean;
}

export function Topbar({
  onOpenMobileMenu,
  operationalAlerts = [],
  alertsError = false,
}: TopbarProps) {
  const { user, signOut } = useAuth();
  const currentUser = user || DEFAULT_ADMIN_FALLBACK;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const notificationsContainerRef = useRef<HTMLDivElement>(null);
  const notificationsTriggerRef = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsPreview(isPreviewMode());
  }, []);

  useEffect(() => {
    if (!showProfileMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showProfileMenu]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === "Escape" && showNotifications) {
        e.preventDefault();
        setShowNotifications(false);
        notificationsTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showNotifications]);

  useEffect(() => {
    if (!showNotifications) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        notificationsContainerRef.current &&
        !notificationsContainerRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showNotifications]);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between gap-2 bg-[#FFFDF7]/95 backdrop-blur-sm px-3 sm:px-6 lg:px-8 border-b border-[#E8E1D1] transition-colors duration-150">
      {/* Mobile Drawer Trigger & Brand */}
      <div className="flex items-center gap-2.5 lg:hidden min-w-0">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          className="rounded-xl border-[#DDD6C5] bg-[#FFFDF7] min-h-[40px] min-w-[40px] h-10 w-10 shrink-0 text-[#172033] hover:bg-[#F7F1E3] shadow-none"
          aria-label="Open mobile menu"
        >
          <Menu className="h-4 w-4 stroke-[2]" />
        </Button>
        <Link href="/" className="flex items-center gap-2 min-w-0">
          <MemphisBrandStarburst size={24} />
          <span className="font-black text-[15px] tracking-tight text-[#172033] truncate">
            SketchHUB
          </span>
        </Link>
      </div>

      {/* Global Search / Command Bar */}
      <div className="hidden sm:flex flex-1 max-w-[460px] lg:max-w-[500px] items-center mr-4">
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="relative w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]/20 dark:focus-visible:ring-white/30 rounded-lg group"
          aria-label="Open universal search dialog"
        >
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 stroke-[2] text-[#5C6475] group-hover:text-[#172033] transition-colors" />
          <div className="flex items-center h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-16 text-[13px] text-[#5C6475] group-hover:border-[#C9C0AC] transition-colors select-none whitespace-nowrap overflow-hidden">
            <span className="truncate">Search events, participants, records...</span>
          </div>
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border border-[#DDD6C5] bg-[#F7F1E3] px-2 py-0.5 text-[10.5px] font-mono font-semibold text-[#5C6475] select-none pointer-events-none">
            <Command className="h-2.5 w-2.5" />
            <span>K</span>
          </div>
        </button>
      </div>

      {/* Right Utilities: Settings, Communications, Notifications & Profile */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* Mobile Search Button */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="sm:hidden flex min-h-[40px] min-w-[40px] h-10 w-10 items-center justify-center rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#F7F1E3]"
          title="Search"
          aria-label="Search"
        >
          <Search className="h-4 w-4 stroke-[2]" />
        </button>

        {/* Quick Settings (Desktop/Tablet — accessible in mobile drawer on <sm) */}
        <Link
          href="/settings"
          className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#DDD6C5] hover:bg-[#FFF9EF] text-[#172033] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-[19px] w-[19px] stroke-[2]" />
        </Link>

        {/* Communications Outbox (Desktop/Tablet — accessible in mobile drawer on <sm) */}
        <Link
          href="/communications"
          className="hidden sm:flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#DDD6C5] hover:bg-[#FFF9EF] text-[#172033] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
          title="Communications Outbox"
          aria-label="Communications Outbox"
        >
          <Mail className="h-[19px] w-[19px] stroke-[2]" />
        </Link>

        {/* Notifications Trigger & Dropdown */}
        <div className="relative hidden sm:block" ref={notificationsContainerRef}>
          <button
            ref={notificationsTriggerRef}
            type="button"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#DDD6C5] hover:bg-[#FFF9EF] text-[#172033] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
            title="Notifications"
            onClick={() => {
              setShowProfileMenu(false);
              setShowNotifications((prev) => !prev);
            }}
            aria-label={`Operational alerts (${operationalAlerts.length} active)`}
            aria-expanded={showNotifications}
            aria-haspopup="true"
            aria-controls="topbar-notifications-panel"
          >
            <Bell className="h-[19px] w-[19px] stroke-[2]" />
            {operationalAlerts.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[#F04438] ring-2 ring-[#FFFDF7]"
              />
            )}
          </button>

          {/* Clean Ivory Notification Dropdown */}
          {showNotifications && (
            <div
              id="topbar-notifications-panel"
              role="region"
              aria-label="Operational alerts"
              className="absolute right-0 mt-2.5 w-[calc(100vw-1.5rem)] max-w-[21rem] rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 shadow-lg z-50"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E8E1D1]">
                <span className="text-xs font-bold text-[#172033]">Operational Alerts</span>
                <span
                  className={cn(
                    "text-[10px] px-2 py-0.5 rounded-full font-bold",
                    alertsError
                      ? "bg-[#FEE2E2] text-[#B91C1C]"
                      : operationalAlerts.length > 0
                      ? "bg-[#FFD600] text-[#172033]"
                      : "bg-[#F4EDE0] text-[#172033]"
                  )}
                >
                  {alertsError ? "Unavailable" : `${operationalAlerts.length} Active`}
                </span>
              </div>

              <div className="py-2.5 space-y-2 max-h-72 overflow-y-auto">
                {alertsError ? (
                  <div className="p-3 rounded-xl border border-[#F04438]/30 bg-[#FEE2E2]/50 text-xs text-[#B91C1C] flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>Unable to load live operational alerts. Please refresh to retry.</span>
                  </div>
                ) : operationalAlerts.length === 0 ? (
                  <div className="p-3 rounded-xl bg-[#FFF9EF] border border-[#DDD6C5] text-center space-y-1">
                    <CheckCircle2 className="h-5 w-5 mx-auto text-[#22A06B]" />
                    <div className="text-xs font-bold text-[#172033]">
                      All systems operational — no active alerts
                    </div>
                    <div className="text-[11px] text-[#5C6475] leading-snug">
                      {isPreview
                        ? "Preview mode active. Connect Supabase for live operational alerts."
                        : "Event capacity, attendance, and mail queues are within normal thresholds."}
                    </div>
                    <Link
                      href="/events"
                      onClick={() => setShowNotifications(false)}
                      className="inline-block mt-1.5 text-[11px] font-bold text-[#1769E8] hover:underline"
                    >
                      View Events
                    </Link>
                  </div>
                ) : (
                  operationalAlerts.map((alert) => (
                    <Link
                      key={alert.id}
                      href={alert.href}
                      onClick={() => setShowNotifications(false)}
                      className="block p-3 rounded-xl bg-[#FFF9EF] border border-[#DDD6C5] hover:bg-[#FAF4E6] transition-colors"
                    >
                      <div className="text-xs font-bold text-[#172033]">
                        {alert.title}
                      </div>
                      <div className="text-[11px] text-[#5C6475] mt-0.5 leading-snug">
                        {alert.description}
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Vertical Hairline Divider */}
        <div className="hidden sm:block h-6 w-px bg-[#E8E1D1] mx-1.5" aria-hidden="true" />

        {/* User Profile & Dropdown Menu */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifications(false);
              setShowProfileMenu((prev) => !prev);
            }}
            aria-expanded={showProfileMenu}
            aria-haspopup="menu"
            aria-label="Account menu"
            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-1 sm:pr-2 hover:bg-[#FFF9EF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
          >
            <Avatar className="h-9 w-9 rounded-full bg-[#172033] text-white">
              <AvatarFallback className="bg-[#172033] text-white text-xs font-bold">
                {getInitials(currentUser.name)}
              </AvatarFallback>
            </Avatar>
            <div className="hidden md:flex flex-col text-left">
              <span className="text-[13px] font-bold text-[#172033] leading-tight">
                {currentUser.name}
              </span>
              <span className="text-[11px] font-medium text-[#5C6475] leading-tight capitalize">
                {currentUser.role.replace("_", " ")}
              </span>
            </div>
            <ChevronDown
              className={cn(
                "hidden sm:block h-4 w-4 stroke-[2] text-[#5C6475] transition-transform duration-150",
                showProfileMenu && "rotate-180 text-[#172033]"
              )}
            />
          </button>

          {showProfileMenu && (
            <div
              role="menu"
              aria-label="User Profile Menu"
              className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-2 shadow-lg z-50"
            >
              <div className="px-3 py-2 border-b border-[#E8E1D1]">
                <p className="text-xs font-bold text-[#172033] truncate">{currentUser.name}</p>
                <p className="text-[11px] text-[#5C6475] truncate">{currentUser.email}</p>
              </div>
              <div className="pt-1.5 space-y-0.5">
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#172033] hover:bg-[#F7F1E3] transition-colors"
                >
                  <Settings className="h-3.5 w-3.5 stroke-[2] text-[#5C6475]" />
                  <span>System Settings</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowProfileMenu(false);
                    signOut();
                  }}
                  aria-label="Sign out"
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#F04438] hover:bg-[#FEE2E2]/60 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5 stroke-[2]" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Global Universal Search Dialog */}
      <GlobalSearchDialog isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </header>
  );
}
