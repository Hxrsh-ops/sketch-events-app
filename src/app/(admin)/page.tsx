import Link from "next/link";
import { Plus } from "lucide-react";
import { MemphisHeroBanner } from "@/components/theme/memphis-ui";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { DashboardKpiRow, DashboardKpiMetrics } from "@/components/dashboard/kpi-cards";
import { ActiveEventsOverview } from "@/components/dashboard/active-events-overview";
import { UpcomingOperations } from "@/components/dashboard/upcoming-operations";
import { OperationsPulse } from "@/components/dashboard/operations-pulse";
import { DeskGatewayCard } from "@/components/dashboard/desk-gateway-card";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { SketchRepository } from "@/lib/supabase/repository";

export default async function AdminDashboardPage() {
  const isPreview = SketchRepository.isPreview();
  let isConnected = true;
  let metrics: DashboardKpiMetrics | undefined = undefined;
  let events: any[] = [];
  let participants: any[] = [];
  let eventBreakdown: string | null = null;
  let pulseData = {
    activeEventsCount: 0,
    draftEventsCount: 0,
    totalRegistrations: 0,
    checkedInCount: 0,
    checkInRate: 0,
    certificatesIssued: 0,
  };

  try {
    const [fetchedEvents, fetchedParticipants, certs] = await Promise.all([
      SketchRepository.listEvents(),
      SketchRepository.listParticipants(),
      SketchRepository.listCertificates(),
    ]);

    events = fetchedEvents;
    participants = fetchedParticipants;

    const activeParticipants = participants.filter((p) => p.status !== "cancelled");
    const totalRegistrations =
      activeParticipants.length > 0
        ? activeParticipants.length
        : events.reduce((acc, e) => acc + (e.registeredCount || 0), 0);
    const totalCapacity = events.reduce((acc, e) => acc + (e.capacity || 0), 0);
    const checkedInCount = activeParticipants.filter((p) => p.attendanceStatus === "checked_in").length;
    const checkInConversion =
      totalRegistrations > 0 ? Math.round((checkedInCount / totalRegistrations) * 100) : 0;
    const activeEventsCount = events.filter(
      (e) => e.lifecycle === "published" || e.lifecycle === "live"
    ).length;
    const draftEventsCount = events.filter((e) => e.lifecycle === "draft").length;
    const completedEventsCount = events.filter((e) => e.lifecycle === "completed").length;
    const certificatesIssued = certs.length;

    metrics = {
      totalRegistrations,
      totalCapacity,
      checkInConversion,
      activeEventsCount,
      certificatesIssued,
      participantsCount: participants.length > 0 ? participants.length : totalRegistrations,
      upcomingEventsCount: activeEventsCount,
      isConnected: true,
    };

    pulseData = {
      activeEventsCount,
      draftEventsCount,
      totalRegistrations,
      checkedInCount,
      checkInRate: checkInConversion,
      certificatesIssued,
    };
    eventBreakdown = `${activeEventsCount} published/live · ${draftEventsCount} draft · ${completedEventsCount} completed`;
  } catch (err) {
    console.warn("[AdminDashboardPage] Metrics calculation fallback:", err);
    isConnected = false;
    metrics = {
      isConnected: false,
    };
  }

  return (
    <div className="flex flex-col gap-5 sm:gap-6 pb-8 max-w-[1440px] mx-auto text-[#172033]">
      <MemphisHeroBanner
        title="Good things happen here."
        description={
          eventBreakdown
            ? `Events · Communities · Campus — ${eventBreakdown}`
            : "Manage events, registrations, check-ins, and certificates from one workspace."
        }
        badge={
          isPreview || !isConnected ? (
            <Badge
              variant="outline"
              className="rounded-full px-3 py-1 text-[10px] uppercase font-bold bg-[#FFFDF7] border-[#172033]/20 text-[#172033]"
            >
              {isPreview ? "Preview Mode" : "Disconnected"}
            </Badge>
          ) : undefined
        }
        action={
          <Link
            href="/events/new"
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "rounded-xl px-5 h-10 gap-2 text-xs sm:text-sm font-bold bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] shadow-none"
            )}
          >
            <Plus className="h-4 w-4 text-[#FFFDF7] shrink-0 stroke-[2.5]" />
            <span>Create Event</span>
          </Link>
        }
      />
      <span className="sr-only">SKETCHHUB WORKSPACE / OVERVIEW — Overview</span>

      {/* Row 1: Five Flat Memphis KPI Cards (Compact 2-Col on Mobile, 5-Col on XL) */}
      <DashboardKpiRow metrics={metrics} isPreview={isPreview} />

      {/* Row 2: Two-column Main Dashboard Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Column (7 cols): Active Events Overview + Operations Dispatch */}
        <div className="lg:col-span-7 flex flex-col space-y-5">
          <ActiveEventsOverview events={events} isPreview={isPreview} />
          <UpcomingOperations events={events} isPreview={isPreview} />
        </div>

        {/* Right Column (5 cols): Quick Actions, Operations Pulse & Desk Gateway */}
        <div className="lg:col-span-5 flex flex-col space-y-5">
          <QuickActions />
          <OperationsPulse
            activeEventsCount={pulseData.activeEventsCount}
            draftEventsCount={pulseData.draftEventsCount}
            totalRegistrations={pulseData.totalRegistrations}
            checkedInCount={pulseData.checkedInCount}
            checkInRate={pulseData.checkInRate}
            certificatesIssued={pulseData.certificatesIssued}
            isConnected={isConnected}
          />
          <DeskGatewayCard />
        </div>
      </div>
    </div>
  );
}
