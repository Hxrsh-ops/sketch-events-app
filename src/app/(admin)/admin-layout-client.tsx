"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { Sidebar, type SidebarActiveEvent } from "@/components/layout/sidebar";
import { Topbar, type OperationalAlertItem } from "@/components/layout/topbar";
import { Button } from "@/components/ui/button";
import { AdminUser } from "@/types";
import { cn } from "@/lib/utils";

export function AdminLayoutClient({
  children,
  user: _user,
  eventCount,
  activeEvent,
  operationalAlerts,
  alertsError,
  isPreview,
}: {
  children: React.ReactNode;
  user: AdminUser | null;
  eventCount?: number | null;
  activeEvent?: SidebarActiveEvent | null;
  operationalAlerts?: OperationalAlertItem[];
  alertsError?: boolean;
  isPreview?: boolean;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  // Auto-close mobile drawer whenever route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Escape key close + body scroll lock while mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#FFF9EF] text-[#172033] transition-colors duration-150">
      {/* Persistent Left Sidebar for Desktop */}
      <Sidebar
        className="hidden lg:flex"
        eventCount={eventCount}
        activeEvent={activeEvent}
        eventLoadError={alertsError}
        isPreview={isPreview}
      />

      {/* Mobile Slide-Out Drawer Overlay */}
      <div
        className={cn(
          "fixed inset-0 z-50 flex lg:hidden transition-opacity duration-200",
          mobileMenuOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        aria-hidden={!mobileMenuOpen}
      >
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-[#172033]/50 backdrop-blur-[2px] transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Slide-Out Memphis Drawer Panel */}
        <div
          className={cn(
            "relative z-10 flex h-full w-[280px] max-w-[85vw] flex-col bg-[#FFFDF7] border-r border-[#DDD6C5] shadow-xl transition-transform duration-200 ease-out",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="absolute top-3 right-3 z-20">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[38px] min-w-[38px] h-9 w-9 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#F7F1E3] shadow-none"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4 stroke-[2.2]" />
            </Button>
          </div>
          <Sidebar
            className="w-full h-full border-r-0"
            onNavigate={() => setMobileMenuOpen(false)}
            eventCount={eventCount}
            activeEvent={activeEvent}
            eventLoadError={alertsError}
            isPreview={isPreview}
          />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <Topbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          operationalAlerts={operationalAlerts}
          alertsError={alertsError}
        />
        <div className="admin-shell-canvas flex-1 w-full">
          <main className="px-4 pt-6 pb-8 sm:px-6 lg:px-8 w-full">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
