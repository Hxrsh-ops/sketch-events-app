import Link from "next/link";
import { ArrowLeft, CalendarX2, AlertTriangle, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SketchRepository } from "@/lib/supabase/repository";
import { verifyAdminSession } from "@/lib/auth/session";
import { AccessDenied } from "@/components/auth/access-denied";
import EventDetailClient from "./event-detail-client";
import { cn } from "@/lib/utils";

interface EventDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function EventDetailPage({ params }: EventDetailPageProps) {
  const { id } = await params;
  const isPreview = SketchRepository.isPreview();
  const session = await verifyAdminSession();

  // Strict RBAC: Event detail is restricted to master_admin and event_manager
  if (session.user?.role !== "master_admin" && session.user?.role !== "event_manager") {
    return (
      <AccessDenied
        currentRole={session.user?.role}
        requiredRoles={["master_admin", "event_manager"]}
        moduleName="Event Operations & Capacity Management"
      />
    );
  }

  let event = null;
  let attendees: any[] = [];
  let rounds: any[] = [];
  let fetchError: string | null = null;

  try {
    const [fetchedEvent, fetchedAttendees, fetchedRounds] = await Promise.all([
      SketchRepository.getEventById(id),
      SketchRepository.getEventAttendees(id).catch(() => []),
      SketchRepository.listRounds(id).catch(() => []),
    ]);
    event = fetchedEvent;
    if (event) {
      attendees = fetchedAttendees;
      rounds = fetchedRounds;
    }
  } catch (err: any) {
    fetchError = err.message || "Failed to load event.";
  }

  // Dedicated Database / Infrastructure Failure State
  if (fetchError) {
    return (
      <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto min-w-0">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Event Directory</span>
        </Link>

        <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/30 dark:bg-red-950/20 p-12 text-center shadow-sm max-w-xl mx-auto space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-2">
              <h1 className="text-lg font-bold text-red-900 dark:text-red-200">
                Database Infrastructure Failure
              </h1>
              <Badge variant="destructive" className="text-[10px] uppercase font-semibold">
                {isPreview ? "Preview Store Error" : "Database Outage"}
              </Badge>
            </div>
            <p className="text-xs text-red-700/80 dark:text-red-300/80 leading-relaxed">
              An error occurred while communicating with the persistence layer:
            </p>
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-white/80 dark:bg-[#111315]/80 p-3 text-xs font-mono text-red-800 dark:text-red-300 text-left overflow-x-auto">
              {fetchError}
            </div>
            <p className="text-[11px] text-[#858B93]  pt-1">
              This is an infrastructure or repository failure, not a confirmation that event &quot;{id}&quot; does not exist.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              href={`/events/${id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full text-xs font-semibold px-4 gap-1.5 border-red-200 dark:border-red-800/40"
              )}
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry Request</span>
            </Link>
            <Link
              href="/events"
              className={cn(
                buttonVariants({ variant: "charcoal", size: "sm" }),
                "rounded-full text-xs font-semibold px-5"
              )}
            >
              Return to Directory
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Graceful, Purposeful 404 Not-Found State
  if (!event) {
    return (
      <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto min-w-0">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Event Directory</span>
        </Link>

        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-12 text-center shadow-none max-w-xl mx-auto space-y-4">
          <CalendarX2 className="mx-auto h-12 w-12 text-[#858B93]  opacity-50" />
          <div className="space-y-1.5">
            <div className="flex items-center justify-center gap-2">
              <h1 className="text-lg font-bold text-[#34383D] ">
                Event Not Found
              </h1>
              <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                {isPreview ? "Preview Store" : "Production DB"}
              </Badge>
            </div>
            <p className="text-xs text-[#858B93]  leading-relaxed">
              We could not locate any event with identifier &quot;{id}&quot;. It may have been archived, renamed, or never created.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/events"
              className={cn(
                buttonVariants({ variant: "charcoal", size: "sm" }),
                "rounded-full text-xs font-semibold px-5"
              )}
            >
              Return to Directory
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <EventDetailClient
      initialEvent={event}
      initialAttendees={attendees}
      initialRounds={rounds}
      isPreview={isPreview}
      currentUserRole={session.user?.role}
    />
  );
}
