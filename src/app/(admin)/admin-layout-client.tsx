"use client";

import { useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MobileDrawer } from "@/components/layout/mobile-drawer";
import { AdminUser } from "@/types";

export function AdminLayoutClient({
  children,
  user,
  eventCount,
  isPreview,
}: {
  children: React.ReactNode;
  user: AdminUser | null;
  eventCount?: number | null;
  isPreview?: boolean;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#FFF9EF] text-[#172033] transition-colors duration-150">
      {/* Persistent Left Sidebar for Desktop */}
      <Sidebar className="hidden lg:flex" eventCount={eventCount} isPreview={isPreview} />

      {/* Mobile Drawer */}
      <MobileDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        eventCount={eventCount}
        isPreview={isPreview}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-x-hidden">
        <Topbar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 px-5 py-6 md:px-7 md:py-7 lg:px-8 max-w-[1560px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
