import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLiveTicketAction } from "@/app/actions/ticket-actions";
import LiveTicketClient from "./live-ticket-client";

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
    notFound();
  }

  return <LiveTicketClient ticket={result.data} bearerToken={token} />;
}
