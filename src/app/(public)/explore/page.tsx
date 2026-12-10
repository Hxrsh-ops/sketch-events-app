import Link from "next/link";
import { Calendar, MapPin, Users, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { SketchRepository } from "@/lib/supabase/repository";
import { formatDate } from "@/lib/utils";
import { EventItem } from "@/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore Campus Events | SketchHUB",
  description: "Discover upcoming hackathons, workshops, exhibitions, and creative sessions on SketchHUB.",
};

export default async function ExploreEventsPage() {
  let events: EventItem[] = [];
  let loadError: string | null = null;

  try {
    const allEvents = await SketchRepository.listEvents();
    events = allEvents.filter(
      (e) => e.lifecycle === "published" || e.lifecycle === "live"
    );
  } catch (err) {
    console.error("[ExploreEventsPage] Failed to load public events:", err);
    loadError = "Unable to load campus events right now. Please try again in a moment.";
  }

  return (
    <div className="space-y-8 py-4">
      <section className="rounded-3xl border-2 border-ink dark:border-[#E2B857]/40 bg-[#FFFDF7] dark:bg-[#181B20] p-6 sm:p-10 shadow-brutal-card dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)] space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border-2 border-ink dark:border-[#E2B857]/50 bg-retro-yellow text-ink font-quicksand font-black text-xs uppercase tracking-wider shadow-brutal-badge">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Public Event Directory</span>
        </div>

        <div className="space-y-2 max-w-2xl">
          <h1 className="font-peachy font-black text-3xl sm:text-5xl text-ink dark:text-[#F4EFE6] tracking-tight leading-[1.08]">
            Discover SketchHUB Experiences
          </h1>
          <p className="font-quicksand font-semibold text-sm sm:text-base text-ink/80 dark:text-[#C5BEB2] leading-relaxed">
            Browse upcoming campus workshops, hackathons, and creative gatherings. Reserve your pass directly — no student account required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/certificates/verify"
            className="btn-brutal inline-flex items-center gap-2 px-5 py-3 rounded-full border-2 border-ink dark:border-[#E2B857]/50 bg-cream dark:bg-[#23272E] text-ink dark:text-[#F4EFE6] font-quicksand font-bold text-xs shadow-brutal-flat"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Verify a Certificate</span>
          </Link>
        </div>
      </section>

      {loadError ? (
        <section
          role="alert"
          className="rounded-3xl border-2 border-ink dark:border-rose-500/40 bg-[#FFFDF7] dark:bg-[#181B20] p-8 text-center space-y-2 shadow-brutal-flat"
        >
          <h2 className="font-peachy font-black text-xl text-ink dark:text-[#F4EFE6]">
            Events Temporarily Unavailable
          </h2>
          <p className="font-quicksand font-semibold text-xs text-ink/75 dark:text-[#B8B0A2]">
            {loadError}
          </p>
        </section>
      ) : events.length === 0 ? (
        <section className="rounded-3xl border-2 border-ink dark:border-[#E2B857]/40 bg-[#FFFDF7] dark:bg-[#181B20] p-10 text-center space-y-2 shadow-brutal-flat">
          <h2 className="font-peachy font-black text-2xl text-ink dark:text-[#F4EFE6]">
            No Public Events Open Yet
          </h2>
          <p className="font-quicksand font-semibold text-xs text-ink/75 dark:text-[#B8B0A2] max-w-md mx-auto">
            New workshops and hackathons will appear here as soon as they are published.
          </p>
        </section>
      ) : (
        <section aria-label="Published events" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((event) => {
            const isFull = event.registrationState === "full" || event.registeredCount >= event.capacity;
            const isClosed = event.registrationState === "closed" || new Date(event.endDate || event.startDate).getTime() < Date.now();
            const isUpcoming = event.registrationState === "upcoming";
            const statusLabel = isFull
              ? "Sold Out"
              : isClosed
              ? "Closed"
              : isUpcoming
              ? "Opening Soon"
              : "Registration Open";

            return (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-3xl border-2 border-ink dark:border-[#E2B857]/35 bg-[#FFFDF7] dark:bg-[#181B20] p-6 shadow-brutal-card dark:shadow-[0_10px_28px_rgba(0,0,0,0.4)] space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full border-2 border-ink bg-retro-yellow text-ink font-quicksand font-black text-[11px] uppercase tracking-wider">
                      {event.category}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full border-2 border-ink font-quicksand font-black text-[11px] uppercase tracking-wider ${
                        isFull || isClosed
                          ? "bg-ink text-white dark:bg-[#2B3038] dark:text-[#F4EFE6]"
                          : isUpcoming
                          ? "bg-retro-mango text-ink"
                          : "bg-retro-orange text-white"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <h2 className="font-peachy font-black text-2xl text-ink dark:text-[#F4EFE6] leading-snug">
                    {event.title}
                  </h2>

                  <p className="font-quicksand font-semibold text-xs sm:text-sm text-ink/80 dark:text-[#C5BEB2] line-clamp-3 leading-relaxed">
                    {event.shortDescription || event.description}
                  </p>
                </div>

                <div className="space-y-4 pt-2 border-t-2 border-ink/10 dark:border-white/10">
                  <div className="space-y-1.5 text-xs font-quicksand font-bold text-ink/85 dark:text-[#D9D2C5]">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-retro-orange" />
                      <span>{formatDate(event.startDate)}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-retro-orange" />
                      <span className="break-words">
                        {event.venue} ({event.venueMode})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 shrink-0 text-retro-orange" />
                      <span>
                        {event.hasTeams ? "Team Event" : "Individual Event"} &bull; {event.capacity} seats
                      </span>
                    </div>
                  </div>

                  <Link
                    href={`/e/${event.slug}`}
                    className="btn-brutal w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border-2 border-ink bg-retro-orange text-white font-quicksand font-black text-xs shadow-brutal-btn"
                  >
                    <span>
                      {isFull || isClosed || isUpcoming ? "View Event Details" : "View & Register"}
                    </span>
                    <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
