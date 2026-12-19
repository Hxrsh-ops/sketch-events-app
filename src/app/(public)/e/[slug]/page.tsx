import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
import { AlertCircle, RefreshCw } from "lucide-react";
import { SketchRepository } from "@/lib/supabase/repository";
import PublicEventClient from "./public-event-client";
import styles from "./ambient-bg.module.css";

interface PublicEventPageProps {
  params: Promise<{ slug: string }>;
}

export default async function PublicEventPage({ params }: PublicEventPageProps) {
  const { slug } = await params;
  const isPreview = SketchRepository.isPreview();

  let event = null;
  let rounds = null;
  let customTicketDesign = null;
  let fetchError: string | null = null;

  try {
    event = await SketchRepository.getEventBySlug(slug);
    if (event) {
      if (event.hasRounds) {
        rounds = await SketchRepository.listRounds(event.id);
      }
      customTicketDesign = await SketchRepository.getEventTicketDesign(event.id);
    }
  } catch (err: any) {
    fetchError = err?.message || "Failed to load event.";
  }

  // Database Infrastructure Failure State (Honest error without leaking internal secrets)
  if (fetchError) {
    return (
      <div className={styles.ambientWrapper}>
        <div className={styles.ambientBackground} aria-hidden="true">
          <div className={styles.ambientFallback} />
          <div className={styles.ambientGlow} />
          <div className={styles.ambientOverlay} />
        </div>
        <div className={`${styles.contentContainer} min-h-[70vh] flex items-center justify-center p-4`}>
          <div className="max-w-md w-full rounded-[24px] border border-rose-300 dark:border-rose-900 bg-white dark:bg-[#1B1E21] p-8 text-center shadow-lg space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-[#17191C] dark:text-[#F1F2F3]">
                Service Temporarily Unavailable
              </h1>
              <p className="text-xs text-[#656B73] dark:text-[#A6ADB5] leading-relaxed">
                We are experiencing difficulties communicating with the event data service. Please try again in a moment.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/explore"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#181B1E] px-5 py-2.5 text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors shadow-sm"
              >
                Browse Events
              </Link>
              <Link
                href={`/e/${slug}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#25292F] dark:bg-[#E8EAED] px-6 py-2.5 text-xs font-semibold text-white dark:text-[#111315] hover:bg-[#17191C] dark:hover:bg-white transition-colors shadow-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Missing, Draft, or Archived Events (HTTP 404 without leaking details)
  if (!event || (event.lifecycle !== "published" && event.lifecycle !== "live")) {
    notFound();
  }

  // Security (VULN-003): Never serialize private WhatsApp communityLink into the
  // public RSC HTML payload prior to registration; pass only a boolean indicator.
  const hasCommunityLink = Boolean(event.communityLink?.trim());
  const publicSafeEvent = {
    ...event,
    communityLink: undefined,
  };

  return (
    <PublicEventClient
      event={publicSafeEvent}
      hasCommunityLink={hasCommunityLink}
      rounds={rounds || undefined}
      isPreview={isPreview}
      customTicketDesign={customTicketDesign || undefined}
    />
  );
}
