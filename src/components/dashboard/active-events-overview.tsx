"use client";

import Link from "next/link";
import { ArrowUpRight, Calendar, MapPin, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { MemphisCornerAccent } from "@/components/theme/memphis-ui";
import { MOCK_EVENTS } from "@/lib/mock-data";
import { EventItem } from "@/types";
import { cn, formatDate } from "@/lib/utils";

interface ActiveEventsOverviewProps {
  events?: EventItem[];
  isPreview?: boolean;
}

export function ActiveEventsOverview({
  events,
  isPreview = false,
}: ActiveEventsOverviewProps) {
  const sourceEvents =
    events !== undefined ? events : isPreview ? MOCK_EVENTS : [];

  const activeEvents = sourceEvents
    .filter(
      (e) =>
        e.lifecycle === "published" ||
        e.lifecycle === "draft" ||
        e.lifecycle === "live"
    )
    .slice(0, 4);

  return (
    <div className="relative overflow-hidden flex h-full flex-col justify-between rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-5 shadow-none">
      <MemphisCornerAccent variant="yellow" />
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 pr-7 sm:pr-8">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#172033] tracking-tight truncate">
              Active &amp; Upcoming Events
            </h3>
            <p className="mt-0.5 text-xs text-[#5C6475] truncate">
              Real-time capacity tracking and event status
            </p>
          </div>

          <Link
            href="/events"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0 h-8 rounded-full border-[#DDD6C5] px-3 text-xs font-bold text-[#172033] bg-[#FFFDF7] hover:bg-[#FAF4E6] shadow-none whitespace-nowrap"
            )}
          >
            <span>View All</span>
            <ChevronRight className="ml-1 h-3.5 w-3.5 text-[#5C6475] shrink-0" />
          </Link>
        </div>

        {/* Events Table / List */}
        {activeEvents.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#DDD6C5] bg-[#FFF9EF] p-8 text-center text-xs font-medium text-[#5C6475]">
            No active or upcoming events scheduled. Click &ldquo;Create Event&rdquo; to launch your first event.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#E8E1D1]">
            {activeEvents.map((event) => {
              const capacity = event.capacity || 1;
              const registered = event.registeredCount || 0;
              const percentFilled = Math.min(
                100,
                Math.round((registered / capacity) * 100)
              );

              return (
                <div
                  key={event.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-[#FFF9EF] rounded-xl px-2 sm:px-2.5 -mx-1"
                >
                  <div className="flex-1 min-w-0 sm:pr-4">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[13px] font-bold text-[#172033] truncate">
                        {event.title}
                      </span>
                      <span className="rounded-full bg-[#F4EDE0] border border-[#DDD6C5] px-2 py-0.5 text-[10px] font-bold text-[#172033] uppercase shrink-0">
                        {event.category}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#5C6475]">
                      <span className="flex items-center gap-1 shrink-0">
                        <Calendar className="h-3.5 w-3.5 stroke-[2] text-[#5C6475] shrink-0" />
                        {formatDate(event.startDate)}
                      </span>
                      <span className="flex items-center gap-1 min-w-0 truncate">
                        <MapPin className="h-3.5 w-3.5 stroke-[2] text-[#5C6475] shrink-0" />
                        <span className="truncate">{event.venue}</span>
                      </span>
                    </div>
                  </div>

                  {/* Capacity Progress & Actions */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4 w-full sm:w-auto shrink-0">
                    <div className="w-full sm:w-32 flex flex-col gap-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#5C6475] tabular-nums">
                          <strong className="text-[#172033] font-bold">
                            {registered}
                          </strong>
                          /{capacity}
                        </span>
                        <span className="text-[#5C6475] font-bold tabular-nums">
                          {percentFilled}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
                        <div
                          style={{ width: `${percentFilled}%` }}
                          className="h-full rounded-full bg-[#1769E8]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                      <Link
                        href={`/events/${event.id}`}
                        className={cn(
                          buttonVariants({ variant: "default", size: "sm" }),
                          "flex-1 sm:flex-initial w-full sm:w-auto h-8 rounded-full px-3.5 text-[11px] font-bold text-[#FFFDF7] bg-[#172033] hover:bg-[#24304A] shadow-none"
                        )}
                      >
                        Manage
                      </Link>
                      <Link
                        href={`/e/${event.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DDD6C5] text-[#5C6475] bg-[#FFFDF7] hover:bg-[#FAF4E6] hover:text-[#172033] transition-colors"
                        title="Open Public Page"
                        aria-label={`Open public page for ${event.title}`}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5 stroke-[2]" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
