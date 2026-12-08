"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Search, Bell, Mail, Menu, Command, LogOut, Settings } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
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

interface TopbarProps {
  onOpenMobileMenu?: () => void;
}

export function Topbar({ onOpenMobileMenu }: TopbarProps) {
  const { user, signOut } = useAuth();
  const currentUser = user || DEFAULT_ADMIN_FALLBACK;
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const notificationsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsPreview(isPreviewMode());
  }, []);

  useEffect(() => {
    if (!showNotifications) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowNotifications(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showNotifications]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between bg-[#FFFDF7]/95 backdrop-blur-sm px-5 sm:px-6 md:px-8 border-b border-[#EAE2D3] transition-colors duration-150">
      {/* Mobile Drawer Trigger & Brand */}
      <div className="flex items-center gap-3 lg:hidden">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          className="rounded-xl border-[#E6DEC8] bg-white h-10 w-10 text-[#172033] hover:bg-[#FAF5E8]"
          aria-label="Open mobile menu"
        >
          <Menu className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-[#172033] p-1 flex items-center justify-center">
            <img src="/sketch-logo.png" alt="Sketch" className="h-[18px] w-[18px] object-contain" />
          </div>
          <span className="font-extrabold text-[15px] tracking-tight text-[#172033]">SketchHUB</span>
        </div>
      </div>

      {/* Global Search / Command Bar */}
      <div className="hidden sm:flex flex-1 max-w-[460px] lg:max-w-[500px] items-center mr-4">
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="relative w-full text-left focus:outline-none group"
          aria-label="Open universal search dialog"
        >
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5B6475] group-hover:text-[#172033] transition-colors" />
          <div className="flex items-center h-10 w-full rounded-full border border-[#E6DEC8] bg-white pl-10 pr-16 text-[13px] text-[#5B6475] group-hover:border-[#D4C9AC] group-hover:shadow-[0_1px_3px_rgba(23,32,51,0.05)] transition-all select-none whitespace-nowrap overflow-hidden">
            <span className="truncate">Search events, participants, records...</span>
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border border-[#E6DEC8] bg-[#FAF5E8] px-2 py-0.5 text-[10.5px] font-mono font-semibold text-[#5B6475] select-none pointer-events-none">
            <Command className="h-2.5 w-2.5" />
            <span>K</span>
          </div>
        </button>
      </div>

      {/* Right Utilities: Settings, Communications, Notifications & Profile */}
      <div className="flex items-center gap-2">
        {/* Mobile Search Button */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="sm:hidden flex h-10 w-10 items-center justify-center rounded-full border border-[#E6DEC8] bg-white text-[#172033] hover:bg-[#FAF5E8]"
          title="Search"
          aria-label="Search"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Quick Settings */}
        <Link
          href="/settings"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#E6DEC8] hover:bg-white text-[#172033] transition-all"
          title="Settings"
          aria-label="Settings"
        >
          <Settings className="h-[18px] w-[18px] stroke-[1.9]" />
        </Link>

        {/* Communications Outbox */}
        <Link
          href="/communications"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#E6DEC8] hover:bg-white text-[#172033] transition-all"
          title="Communications Outbox"
          aria-label="Communications Outbox"
        >
          <Mail className="h-[18px] w-[18px] stroke-[1.9]" />
        </Link>

        {/* Notifications Trigger */}
        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-transparent hover:border-[#E6DEC8] hover:bg-white text-[#172033] transition-all"
            title="Notifications"
            onClick={() => setShowNotifications((prev) => !prev)}
            aria-label="Notifications"
            aria-expanded={showNotifications}
            aria-haspopup="true"
          >
            <Bell className="h-[18px] w-[18px] stroke-[1.9]" />
            <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[#F04438] ring-2 ring-[#FFFDF7]" />
          </button>

          {/* Clean Ivory Notification Dropdown */}
          {showNotifications && (
            <div
              role="region"
              aria-label="Operational Alerts"
              className="absolute right-0 mt-2.5 w-[21rem] rounded-2xl border border-[#E6DEC8] bg-white p-4 shadow-xl z-50"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#EAE2D3]">
                <span className="text-xs font-bold text-[#172033]">Operational Alerts</span>
                <span className="text-[10px] text-[#172033] bg-[#FEF08A] px-2 py-0.5 rounded-full font-bold">
                  0 Active
                </span>
              </div>
              <div className="py-3">
                <div className="p-3 rounded-xl bg-[#FFF9EF] border border-[#E6DEC8] text-center">
                  <div className="text-xs font-bold text-[#172033]">
                    All systems operational — no active alerts
                  </div>
                  <div className="text-[11px] text-[#5B6475] mt-1 leading-snug">
                    {isPreview
                      ? "Preview mode active. Connect Supabase for live operational alerts."
                      : "Event capacity, attendance, and mail queues are within normal thresholds."}
                  </div>
                  <Link
                    href="/events"
                    onClick={() => setShowNotifications(false)}
                    className="inline-block mt-2.5 text-[11px] font-bold text-[#1769E8] hover:underline"
                  >
                    View Events
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="flex items-center gap-2.5 pl-3 ml-1 border-l border-[#EAE2D3]">
          <Avatar className="h-9 w-9 rounded-full bg-[#172033] text-white shadow-xs">
            <AvatarFallback className="bg-[#172033] text-white text-xs font-bold">
              {getInitials(currentUser.name)}
            </AvatarFallback>
          </Avatar>
          <div className="hidden md:flex flex-col text-left">
            <span className="text-[13px] font-bold text-[#172033] leading-tight">
              {currentUser.name}
            </span>
            <span className="text-[11px] font-medium text-[#5B6475] leading-tight capitalize">
              {currentUser.role.replace("_", " ")}
            </span>
          </div>

          {/* Quick Sign Out Action */}
          <button
            type="button"
            onClick={() => signOut()}
            title="Sign out of SketchHUB"
            className="ml-1 flex h-11 w-11 items-center justify-center rounded-lg text-[#6B7280] dark:text-[#9CA3AF] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Global Universal Search Dialog */}
      <GlobalSearchDialog isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </header>
  );
}
