"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Search,
  Calendar,
  MapPin,
  Users,
  ArrowUpRight,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ArrowRight,
  MoreHorizontal,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MemphisHeroBanner, MemphisFilterPill } from "@/components/theme/memphis-ui";
import { getStoredEvents } from "@/lib/registration-store";
import { formatDate } from "@/lib/utils";
import { EventItem } from "@/types";

interface EventsDirectoryClientProps {
  initialEvents: EventItem[];
  initialError?: string | null;
  isPreview: boolean;
}

const REFERENCE_EVENT_THUMBNAILS: Record<string, string> = {
  "demo event": "/images/events/event-demo-1.jpg",
  "demo 2": "/images/events/event-demo-2.jpg",
  "sketch": "/images/events/event-sketch.jpg",
  "qa solo ui workshop 2026": "/images/events/event-qa-solo-ui.jpg",
  "launch qa solo 2026": "/images/events/event-launch-qa-solo.jpg",
  "launch qa team hack 2026": "/images/events/event-launch-qa-team.jpg",
};

function resolveEventCardThumbnail(event: EventItem): string {
  const key = (event.title || "").trim().toLowerCase();
  if (REFERENCE_EVENT_THUMBNAILS[key]) {
    return REFERENCE_EVENT_THUMBNAILS[key];
  }
  return event.directoryImage || event.posterUrl || event.heroImage || "/images/events/event-demo-1.jpg";
}

const CATEGORIES = [
  "all",
  "Design",
  "Workshop",
  "Hackathon",
  "Conference",
  "Exhibition",
  "Social",
] as const;

export default function EventsDirectoryClient({
  initialEvents,
  initialError = null,
  isPreview,
}: EventsDirectoryClientProps) {
  const [events, setEvents] = useState<EventItem[]>(initialEvents);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [copiedEventId, setCopiedEventId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [openMenuId]);

  const handleCopyEventLink = async (e: React.MouseEvent, item: EventItem) => {
    e.preventDefault();
    e.stopPropagation();
    const publicUrl = `${window.location.origin}/e/${item.slug || item.id}`;

    if (typeof navigator !== "undefined" && navigator.share && /mobile|android|iphone/i.test(navigator.userAgent)) {
      try {
        await navigator.share({
          title: item.title,
          url: publicUrl,
        });
        setCopiedEventId(item.id);
        setTimeout(() => setCopiedEventId(null), 2500);
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedEventId(item.id);
      setTimeout(() => setCopiedEventId(null), 2500);
    } catch {
      // Fallback
    }
  };

  // In Preview Mode, sync with local store updates
  useEffect(() => {
    if (isPreview) {
      const handleStoreUpdate = () => {
        setEvents(getStoredEvents());
      };
      window.addEventListener("sketch_store_updated", handleStoreUpdate);
      return () => window.removeEventListener("sketch_store_updated", handleStoreUpdate);
    }
  }, [isPreview]);

  // Dynamic counts for lifecycle tabs based on active category & search
  const filterTabs = useMemo(() => {
    const baseList = events.filter((e) => {
      const matchCat =
        selectedCategory === "all" ||
        e.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchSearch =
        !searchQuery.trim() ||
        e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.venue.toLowerCase().includes(searchQuery.toLowerCase()) ||
        e.shortDescription.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });

    return [
      { id: "all", label: "All Events", count: baseList.length },
      {
        id: "published",
        label: "Published",
        count: baseList.filter((e) => e.lifecycle === "published" || e.lifecycle === "live").length,
      },
      {
        id: "completed",
        label: "Completed",
        count: baseList.filter((e) => e.lifecycle === "completed").length,
      },
      {
        id: "draft",
        label: "Drafts",
        count: baseList.filter((e) => e.lifecycle === "draft").length,
      },
    ];
  }, [events, selectedCategory, searchQuery]);

  // Filtered event cards displayed in the grid
  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      const matchesTab =
        activeTab === "all" ||
        (activeTab === "published" && (evt.lifecycle === "published" || evt.lifecycle === "live")) ||
        evt.lifecycle.toLowerCase() === activeTab.toLowerCase();

      const matchesCategory =
        selectedCategory === "all" ||
        evt.category.toLowerCase() === selectedCategory.toLowerCase();

      const matchesSearch =
        !searchQuery.trim() ||
        evt.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        evt.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        evt.venue.toLowerCase().includes(searchQuery.toLowerCase()) ||
        evt.shortDescription.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesTab && matchesCategory && matchesSearch;
    });
  }, [events, activeTab, selectedCategory, searchQuery]);

  return (
    <div className="flex flex-col space-y-5 pb-12 text-[#172033] min-w-0 overflow-x-hidden">
      {/* Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        title="Events"
        description="Manage your events, schedules, and registration capacity."
        badge={
          isPreview ? (
            <Badge variant="outline" className="text-[10px] uppercase font-bold bg-[#FFFDF7] border-[#172033]/20 text-[#172033]">
              Preview
            </Badge>
          ) : undefined
        }
        action={
          <Link href="/events/new">
            <Button
              variant="default"
              className="rounded-xl gap-2 font-bold shadow-none text-xs sm:text-sm h-10 px-5 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A]"
            >
              <Plus className="h-4 w-4 text-[#FFFDF7]" />
              <span>Create Event</span>
            </Button>
          </Link>
        }
      />

      {/* Production Database Error Banner */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F04438]/30 bg-[#FEE2E2]/40 p-4 text-[#991B1B]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#F04438] shrink-0 mt-0.5" />
            <div className="flex-1 text-xs space-y-1">
              <h3 className="font-bold text-sm text-[#7F1D1D]">Database Connection Alert</h3>
              <p className="text-[#991B1B]">
                Unable to load events from the persistent database: <code className="bg-[#FEE2E2] px-1 py-0.5 rounded font-mono text-[#7F1D1D]">{error}</code>
              </p>
              <p className="text-[11px] text-[#B91C1C] pt-1">
                Notice: Mock events are strictly not substituted in production to preserve data integrity.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
              className="rounded-xl text-xs font-bold gap-1.5 border-[#F04438]/30 bg-[#FFFDF7] hover:bg-[#FEE2E2]/50 text-[#991B1B] shadow-none"
            >
              <RefreshCw className="h-3 w-3 text-[#B91C1C]" />
              <span>Retry</span>
            </Button>
          </div>
        </div>
      )}

      {/* Filter Pills, Category Selector & Search Bar */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Individual Bordered Status Pill Buttons */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Event status filter">
            {filterTabs.map((tab) => (
              <MemphisFilterPill
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                active={activeTab === tab.id}
                activeTone="yellow"
                count={tab.count}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </MemphisFilterPill>
            ))}
          </div>

          {/* Rounded Search Input */}
          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475]" />
            <input
              type="text"
              placeholder="Search events, venues, tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8]"
            />
          </div>
        </div>

        {/* Category Pill Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs max-w-full">
          <span className="text-[#172033] text-xs font-bold pr-1 shrink-0">Category:</span>
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <MemphisFilterPill
                key={cat}
                active={isSelected}
                activeTone="ink"
                onClick={() => setSelectedCategory(cat)}
                className="shrink-0"
              >
                {cat === "all" ? "All Categories" : cat}
              </MemphisFilterPill>
            );
          })}
        </div>
      </div>

      {/* Events Grid */}
      <AnimatePresence mode="wait" initial={false}>
        {filteredEvents.length === 0 ? (
          <motion.div
            key="empty-state"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="rounded-[16px] border border-dashed border-[#DDD6C5] bg-[#FFFDF7] p-12 text-center shadow-none flex flex-col items-center justify-center"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FAF4E6] border border-[#DDD6C5] text-[#5C6475] mb-3.5">
              <Calendar className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-[#172033]">No events match your filter</h3>
            <p className="mt-1 text-xs text-[#5C6475] max-w-sm leading-relaxed">
              Try adjusting your search query, clearing category selection, or switching the active lifecycle filter.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveTab("all");
                setSelectedCategory("all");
                setSearchQuery("");
              }}
              className="mt-4 rounded-full border-[#DDD6C5] text-xs font-bold text-[#172033] bg-[#FFFDF7] hover:bg-[#FAF4E6] shadow-none"
            >
              Reset Filters
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key={activeTab + selectedCategory + (searchQuery ? `_q_${searchQuery}` : "")}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {filteredEvents.map((event) => {
              const percentFilled = Math.min(
                100,
                Math.round((event.registeredCount / Math.max(1, event.capacity)) * 100)
              );
              const barColor =
                percentFilled >= 80
                  ? "bg-[#FFD600]"
                  : percentFilled >= 3
                  ? "bg-[#1769E8]"
                  : "bg-[#F04438]";
              const lifecyclePill =
                event.lifecycle === "published" || event.lifecycle === "live"
                  ? "bg-[#43A66B] text-white"
                  : event.lifecycle === "completed"
                  ? "bg-[#C8B8FF] text-[#172033]"
                  : "bg-[#EFE8D8] text-[#172033]";
              const isMenuOpen = openMenuId === event.id;

              return (
                <div
                  key={event.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-[16px] border border-[#DDD6C5] bg-[#FFFDF7] shadow-none transition-colors duration-150 hover:border-[#C9C0AC]"
                >
                  {/* Inset Rounded Thumbnail Container */}
                  <div className="p-2.5 pb-0">
                    <div className="relative h-44 w-full overflow-hidden rounded-[12px] bg-[#FAF4E6]">
                      <img
                        src={resolveEventCardThumbnail(event)}
                        alt={event.title}
                        style={{ objectPosition: event.directoryImageFocalPoint || event.focalPoint || "center center" }}
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
                      />

                      <div className="absolute top-2.5 left-2.5 flex gap-2">
                        <span className="rounded-full bg-[#172033] px-3 py-1 text-[10.5px] font-bold text-[#FFFDF7]">
                          {event.category}
                        </span>
                      </div>

                      <div className="absolute top-2.5 right-2.5">
                        <span className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${lifecyclePill}`}>
                          {event.lifecycle}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Body Details */}
                  <div className="flex flex-1 flex-col px-4 pt-3.5 pb-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[17px] font-extrabold text-[#172033] line-clamp-1 tracking-tight">
                        {event.title}
                      </h3>
                      <div
                        className="relative shrink-0"
                        ref={isMenuOpen ? menuContainerRef : undefined}
                      >
                        <button
                          type="button"
                          aria-label={`More actions for ${event.title}`}
                          aria-expanded={isMenuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId(isMenuOpen ? null : event.id);
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                        {isMenuOpen && (
                          <div className="absolute right-0 top-8 z-30 w-44 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] p-1.5 shadow-md text-xs">
                            <Link
                              href={`/events/${event.id}`}
                              onClick={() => setOpenMenuId(null)}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 font-semibold text-[#172033] hover:bg-[#FAF4E6]"
                            >
                              <span>Manage Event</span>
                              <ArrowRight className="h-3.5 w-3.5 text-[#5C6475]" />
                            </Link>
                            <button
                              type="button"
                              onClick={(e) => {
                                handleCopyEventLink(e, event);
                                setOpenMenuId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-semibold text-[#172033] hover:bg-[#FAF4E6]"
                            >
                              <Copy className="h-3.5 w-3.5 text-[#5C6475]" />
                              <span>Copy Public Link</span>
                            </button>
                            <Link
                              href={`/e/${event.slug || event.id}`}
                              target="_blank"
                              onClick={() => setOpenMenuId(null)}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 font-semibold text-[#172033] hover:bg-[#FAF4E6]"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#5C6475]" />
                              <span>Open Public Page</span>
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="mt-1 text-xs text-[#5C6475] line-clamp-2 leading-relaxed">
                      {event.shortDescription || event.description}
                    </p>

                    {/* Meta info */}
                    <div className="mt-3.5 space-y-1.5 text-xs text-[#172033]">
                      <div className="flex items-center gap-2 font-medium">
                        <Calendar className="h-3.5 w-3.5 text-[#5C6475] shrink-0" />
                        <span>{formatDate(event.startDate)}</span>
                      </div>
                      <div className="flex items-center gap-2 font-medium">
                        <MapPin className="h-3.5 w-3.5 text-[#5C6475] shrink-0" />
                        <span className="truncate">{event.venue}</span>
                      </div>
                    </div>

                    {/* Capacity Progress Bar */}
                    <div className="mt-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#172033] flex items-center gap-2 font-semibold">
                          <Users className="h-3.5 w-3.5 text-[#5C6475]" />
                          <span className="tabular-nums font-bold">
                            {event.registeredCount} / {event.capacity}
                          </span>
                        </span>
                        <span className="text-[#172033] font-bold tabular-nums">{percentFilled}% Filled</span>
                      </div>
                      <div className="h-[7px] w-full overflow-hidden rounded-full bg-[#EFE9DA]">
                        <div
                          style={{ width: `${Math.max(percentFilled, event.registeredCount > 0 ? 4 : 0)}%` }}
                          className={`h-full rounded-full ${barColor} transition-all duration-300`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E1D1] bg-[#FFFDF7] px-4 py-3">
                    {event.lifecycle === "published" || event.lifecycle === "live" || event.lifecycle === "completed" ? (
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => handleCopyEventLink(e, event)}
                          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#172033] hover:text-[#1769E8] transition-colors whitespace-nowrap"
                          title="Copy public event link"
                        >
                          {copiedEventId === event.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#22A06B]" />
                              <span className="text-[#166534] font-bold">Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 text-[#5C6475]" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                        <span className="text-[#C9C0AC]">·</span>
                        <Link
                          href={`/e/${event.slug || event.id}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#172033] hover:underline whitespace-nowrap"
                        >
                          <Globe className="h-3.5 w-3.5 text-[#5C6475]" />
                          <span>Public Page</span>
                          <ArrowUpRight className="h-3 w-3 text-[#5C6475]" />
                        </Link>
                      </div>
                    ) : (
                      <span className="text-[11.5px] font-medium text-[#5C6475] italic">
                        {event.lifecycle === "archived"
                          ? "Archived"
                          : "Draft (Unpublished)"}
                      </span>
                    )}

                    <Link href={`/events/${event.id}`} className="shrink-0">
                      <Button
                        variant="default"
                        size="sm"
                        className="h-8 rounded-full bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] px-4 text-xs font-bold gap-1.5 shadow-none"
                      >
                        <span>Manage</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
