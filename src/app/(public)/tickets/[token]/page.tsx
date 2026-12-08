import { Metadata } from "next";
import { getLiveTicketAction } from "@/app/actions/ticket-actions";
import LiveTicketClient from "./live-ticket-client";
import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Admission Ticket | SKETCHHUB Events",
  description: "Official verified event entry pass with static QR credential for desk check-in.",
  referrer: "no-referrer",
  robots: "noindex, nofollow",
};

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function LiveTicketPage({ params }: PageProps) {
  const { token } = await params;

  const result = await getLiveTicketAction(token);

  if (!result.success || !result.data) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-3xl bg-[#FFFDF7] dark:bg-[#181B20] border-2 border-ink dark:border-[#E2B857]/35 text-[#17191C] dark:text-[#F4EFE6] text-center space-y-4 shadow-brutal-card dark:shadow-2xl">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="font-peachy font-black text-xl tracking-tight text-[#17191C] dark:text-[#F4EFE6]">
            Ticket Pass Not Found
          </h1>
          <p className="font-quicksand font-semibold text-xs text-[#656B73] dark:text-[#B8B0A2] leading-relaxed">
            {result.message || "This ticket access link is invalid, expired, or has been revoked by the event administration."}
          </p>
          <div className="pt-2">
            <Link
              href="/explore"
              className="btn-brutal inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border-2 border-ink dark:border-[#E2B857]/50 bg-retro-yellow text-[#17191C] font-quicksand font-black text-xs shadow-brutal-flat"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Event Platform</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <LiveTicketClient ticket={result.data} bearerToken={token} />;
}
