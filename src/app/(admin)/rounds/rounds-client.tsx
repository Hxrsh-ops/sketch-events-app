"use client";

import { useState, useEffect } from "react";
import {
  GitBranch,
  MapPin,
  Users,
  CheckCircle2,
  Check,
  ArrowRight,
  Trophy,
  Plus,
  AlertTriangle,
  RefreshCw,
  Edit2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Flag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { MemphisHeroBanner, MemphisCornerAccent } from "@/components/theme/memphis-ui";
import { SlideOver } from "@/components/ui/slide-over";
import { Input } from "@/components/ui/input";
import { Round, EventItem } from "@/types";
import {
  createRoundAction,
  updateRoundAction,
  deleteRoundAction,
  setRoundStatusAction,
  reorderRoundsAction,
} from "@/app/actions/round-actions";

interface RoundsClientProps {
  initialEvents: EventItem[];
  initialRounds: Round[];
  isPreview: boolean;
  initialError?: string | null;
}

export default function RoundsClient({
  initialEvents,
  initialRounds,
  isPreview,
  initialError,
}: RoundsClientProps) {
  const [events] = useState<EventItem[]>(initialEvents);
  const [rounds, setRounds] = useState<Round[]>(initialRounds);
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialEvents[0]?.id || "evt-01"
  );

  // Honor ?event=<id> query param when navigated from Analytics Live Event Throughput
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramEventId = params.get("event");
    if (paramEventId && events.some((ev) => ev.id === paramEventId)) {
      setSelectedEventId(paramEventId);
    }
  }, [events]);
  const [selectedRound, setSelectedRound] = useState<Round | null>(null);
  const [isAddStageOpen, setIsAddStageOpen] = useState(false);
  const [isEditStageOpen, setIsEditStageOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states for Add / Edit
  const [stageName, setStageName] = useState("");
  const [stageVenue, setStageVenue] = useState("");
  const [stageEligible, setStageEligible] = useState("10");
  const [stageAdvanced, setStageAdvanced] = useState("0");

  const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0];
  const eventRounds = rounds
    .filter((r) => r.eventId === selectedEventId)
    .sort((a, b) => a.order - b.order);

  const eventOptions = events.map((e) => ({
    value: e.id,
    label: `${e.title} (${e.hasRounds ? "Multi-Stage" : "Single Stage"})`,
  }));

  // Handle Add Stage
  const handleOpenAddStage = () => {
    setStageName("");
    setStageVenue(selectedEvent?.venue || "");
    setStageEligible("10");
    setStageAdvanced("0");
    setActionError(null);
    setIsAddStageOpen(true);
  };

  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await createRoundAction({
        eventId: selectedEventId,
        name: stageName.trim(),
        venue: stageVenue.trim() || "Main Auditorium",
        eligibleCount: parseInt(stageEligible) || 10,
        advancedCount: parseInt(stageAdvanced) || 0,
        order: eventRounds.length + 1,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setRounds((prev) => [...prev, res.data]);
      setIsAddStageOpen(false);
      setFeedbackMessage(`Stage "${res.data.name}" successfully created.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to create stage.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Edit Stage
  const handleOpenEditStage = (round: Round) => {
    setStageName(round.name);
    setStageVenue(round.venue);
    setStageEligible(String(round.eligibleCount));
    setStageAdvanced(String(round.advancedCount || 0));
    setActionError(null);
    setIsEditStageOpen(true);
  };

  const handleUpdateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRound || !stageName.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await updateRoundAction({
        id: selectedRound.id,
        eventId: selectedRound.eventId,
        name: stageName.trim(),
        venue: stageVenue.trim() || "Main Auditorium",
        eligibleCount: parseInt(stageEligible) || 10,
        advancedCount: parseInt(stageAdvanced) || 0,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setRounds((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      setSelectedRound(res.data);
      setIsEditStageOpen(false);
      setFeedbackMessage(`Stage "${res.data.name}" updated successfully.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to update stage.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Advance Stage Status
  const handleAdvanceProgression = async (round: Round) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);

    const nextStatus =
      round.status === "upcoming"
        ? "in_progress"
        : round.status === "in_progress"
        ? "completed"
        : "upcoming";

    try {
      const res = await setRoundStatusAction({
        id: round.id,
        eventId: round.eventId,
        status: nextStatus,
        advancedCount: nextStatus === "completed" ? round.eligibleCount : round.advancedCount,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setRounds((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
      if (nextStatus === "completed") {
        setSelectedRound(null);
      } else {
        setSelectedRound(res.data);
      }
      setFeedbackMessage(
        `Stage "${res.data.name}" status updated to ${nextStatus.replace("_", " ")}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to update progression.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delete Stage
  const handleDeleteStage = async (round: Round) => {
    if (isSubmitting) return;
    if (!window.confirm(`Are you sure you want to delete stage "${round.name}"?`)) return;

    setIsSubmitting(true);
    setActionError(null);

    try {
      const res = await deleteRoundAction({
        id: round.id,
        eventId: round.eventId,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setRounds((prev) => prev.filter((r) => r.id !== round.id));
      setSelectedRound(null);
      setFeedbackMessage(`Stage "${round.name}" removed successfully.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to delete stage.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Reorder Stage
  const handleMoveStage = async (round: Round, direction: "up" | "down") => {
    if (isSubmitting) return;
    const currentIndex = eventRounds.findIndex((r) => r.id === round.id);
    if (currentIndex < 0) return;

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= eventRounds.length) return;

    const newRounds = [...eventRounds];
    const [moved] = newRounds.splice(currentIndex, 1);
    newRounds.splice(targetIndex, 0, moved);

    const newOrderIds = newRounds.map((r) => r.id);

    setIsSubmitting(true);
    try {
      const res = await reorderRoundsAction({
        eventId: selectedEventId,
        roundIds: newOrderIds,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setRounds((prev) => {
        const otherEventRounds = prev.filter((r) => r.eventId !== selectedEventId);
        return [...otherEventRounds, ...res.data];
      });
      setFeedbackMessage("Stage sequence updated.");
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to reorder stages.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (initialError) {
    return (
      <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto min-w-0">
        <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/30 dark:bg-red-950/20 p-12 text-center shadow-sm max-w-xl mx-auto space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-red-900 dark:text-red-200">
              Database Infrastructure Failure
            </h1>
            <p className="text-xs text-red-700/80 dark:text-red-300/80 leading-relaxed">
              Failed to load competition stages from PostgreSQL:
            </p>
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-white/80 dark:bg-[#111315]/80 p-3 text-xs font-mono text-red-800 dark:text-red-300 text-left overflow-x-auto">
              {initialError}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
            className="rounded-full text-xs font-semibold px-4 gap-1.5 border-red-200 dark:border-red-800/40"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry Request</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-5 pb-12 text-[#172033]">
      {/* Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        title="Rounds & Stages"
        description="Configure competition stages, shortlist finalists, and track progression."
        badge={
          isPreview ? (
            <Badge variant="outline" className="text-[10px] uppercase font-bold bg-[#FFFDF7] border-[#172033]/20 text-[#172033]">
              Preview
            </Badge>
          ) : undefined
        }
        action={
          <Button
            variant="default"
            className="rounded-xl gap-2 text-xs sm:text-sm font-bold shadow-none h-10 px-5 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A]"
            onClick={handleOpenAddStage}
          >
            <Plus className="h-4 w-4 text-[#FFFDF7]" />
            <span>Add Stage</span>
          </Button>
        }
      />

      {/* Competition Scope Flat Ivory Card */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between rounded-[16px] border border-[#DDD6C5] bg-[#FFFDF7] px-5 py-3 shadow-none gap-3">
        <div className="flex items-center gap-3 text-sm text-[#172033] font-extrabold">
          <Trophy className="h-4 w-4 text-[#172033] shrink-0" />
          <span>Competition Scope</span>
          <span className="hidden sm:block h-5 w-px bg-[#DDD6C5] ml-1" aria-hidden="true" />
        </div>
        <div className="w-full sm:w-80">
          <CustomSelect
            options={eventOptions}
            value={selectedEventId}
            onChange={(val) => {
              setSelectedEventId(val);
              setFeedbackMessage(null);
              setActionError(null);
            }}
          />
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackMessage && (
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] p-4 text-xs flex items-center justify-between shadow-none">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22A06B]" />
            <span className="font-semibold">{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-[11px] font-bold text-[#5C6475] hover:text-[#172033] underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error Alert */}
      {actionError && (
        <div className="rounded-2xl border border-[#F04438]/30 bg-[#FEE2E2]/50 text-[#991B1B] p-4 text-xs flex items-center justify-between shadow-none">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F04438]" />
            <span className="font-semibold">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-[11px] font-bold text-[#B91C1C] hover:underline ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Single-Stage / No-Rounds Informative State */}
      {eventRounds.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-[#DDD6C5] bg-[#FFFDF7] p-10 text-center shadow-none space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FAF4E6] border border-[#DDD6C5] text-[#172033]">
            <GitBranch className="h-5 w-5" />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="text-base font-extrabold text-[#172033]">
              {selectedEvent?.hasRounds
                ? `No Stages Added Yet — ${selectedEvent?.title}`
                : `Single-Stage Event — ${selectedEvent?.title}`}
            </h2>
            <p className="mt-1 text-xs text-[#5C6475] leading-relaxed">
              {selectedEvent?.hasRounds
                ? "This event supports multi-stage progression, but no rounds have been created yet. Add your first stage below to begin advancing participants."
                : "This event is configured as a single open session without elimination stages. All registered and checked-in attendees participate directly in the main activity."}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenAddStage}
            className="rounded-full border-[#DDD6C5] bg-[#FFFDF7] hover:bg-[#FAF4E6] text-[#172033] text-xs font-bold shadow-none"
          >
            Configure Multi-Stage Pipeline
          </Button>
        </div>
      ) : (
        /* Multi-Stage Progression Pipeline */
        <div className="space-y-5">
          {/* Active Competition Pipeline Timeline Card */}
          <div className="rounded-[16px] border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-[#5C6475]">
                  ACTIVE COMPETITION PIPELINE
                </span>
                <div className="flex flex-wrap items-center gap-2.5 mt-1">
                  <h2 className="text-[19px] font-extrabold tracking-tight text-[#172033]">
                    {selectedEvent?.title} — {eventRounds.length}-Stage Progression
                  </h2>
                  <span className="h-[4px] w-7 rounded-full bg-[#F04438] shrink-0" aria-hidden="true" />
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#43A66B]/40 px-3.5 py-1 text-xs font-bold shrink-0">
                <span>
                  {eventRounds.filter((r) => r.status === "completed").length} of {eventRounds.length} Completed
                </span>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" />
              </span>
            </div>

            {/* Visual Horizontal Progression Track */}
            <div className="mt-7 flex items-start overflow-x-auto pb-1 px-2 sm:px-6">
              {eventRounds.map((rnd) => {
                const done = rnd.status === "completed";
                const live = rnd.status === "in_progress";
                return (
                  <div key={`track-${rnd.id}`} className="flex items-start flex-1 min-w-[150px]">
                    <div className="flex flex-col items-center shrink-0">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold border-2 ${
                          done
                            ? "bg-[#172033] text-white border-[#22A06B]"
                            : live
                            ? "bg-[#FFD600] text-[#172033] border-[#E5C200]"
                            : "bg-[#FFFDF7] text-[#5C6475] border-[#DDD6C5]"
                        }`}
                      >
                        {done ? <Check className="h-4 w-4 stroke-[3] text-white" /> : rnd.order}
                      </div>
                      <span
                        className={`mt-2 text-[11.5px] font-bold text-center truncate max-w-[140px] ${
                          done ? "text-[#166534]" : "text-[#172033]"
                        }`}
                      >
                        {rnd.name}
                      </span>
                    </div>
                    <div
                      className={`h-[7px] flex-1 mx-2 mt-[15px] rounded-full ${
                        done ? "bg-[#22A06B]" : live ? "bg-[#FFD600]" : "bg-[#EFE9DA]"
                      }`}
                    />
                  </div>
                );
              })}
              <div className="flex flex-col items-center shrink-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#43A66B] bg-[#FFFDF7] text-[#172033]">
                  <Flag className="h-4 w-4 text-[#172033]" />
                </div>
                <span className="mt-2 text-[11.5px] font-bold text-[#5C6475]">Final</span>
              </div>
            </div>
          </div>

          {/* Stage Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {eventRounds.map((round, index) => {
              const isCompleted = round.status === "completed";
              const isActive = round.status === "in_progress";
              const statusLabel = isCompleted
                ? "COMPLETED"
                : isActive
                ? "ACTIVE"
                : "PENDING";

              return (
                <div
                  key={round.id}
                  className={`relative overflow-hidden rounded-[16px] border bg-[#FFFDF7] shadow-none flex flex-col justify-between transition-colors duration-150 ${
                    isActive
                      ? "border-[#1769E8]"
                      : "border-[#DDD6C5] hover:border-[#C9C0AC]"
                  }`}
                >
                  {/* Top-Right Yellow Memphis Corner Arc */}
                  <MemphisCornerAccent variant="yellow" className="h-14 w-14" />

                  {/* Upper Content Area (Header + 3-Column Metadata + Bottom-Right Blue Corner/Dots) */}
                  <div className="relative overflow-hidden">
                    {/* Header */}
                    <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5 pb-4 pr-14">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                            isCompleted
                              ? "bg-[#22A06B] text-white"
                              : isActive
                              ? "bg-[#FFD600] text-[#172033]"
                              : "bg-[#172033] text-white"
                          }`}
                        >
                          {round.order}
                        </span>
                        <h3 className="text-[17px] font-extrabold text-[#172033] tracking-tight truncate">
                          {round.name}
                        </h3>
                        {eventRounds.length > 1 && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0 || isSubmitting}
                              onClick={() => handleMoveStage(round, "up")}
                              title="Move up"
                              className="p-1 rounded text-[#5C6475] hover:text-[#172033] hover:bg-[#FAF4E6] disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={index === eventRounds.length - 1 || isSubmitting}
                              onClick={() => handleMoveStage(round, "down")}
                              title="Move down"
                              className="p-1 rounded text-[#5C6475] hover:text-[#172033] hover:bg-[#FAF4E6] disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider border shrink-0 whitespace-nowrap ${
                          isCompleted
                            ? "bg-[#FFFDF7] text-[#166534] border-[#22A06B]"
                            : isActive
                            ? "bg-[#FEF08A] text-[#854D0E] border-[#E5C200]"
                            : "bg-[#FAF4E6] text-[#5C6475] border-[#DDD6C5]"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* 3-Column Metadata Row with Crisp Vertical Dividers */}
                    <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 px-5 pb-5 pr-16 gap-y-2.5 text-xs text-[#172033]">
                      <div className="flex items-start gap-2 sm:pr-4">
                        <MapPin className="h-4 w-4 text-[#172033] shrink-0 mt-0.5" />
                        <span className="font-semibold leading-snug">{round.venue}</span>
                      </div>

                      <div className="flex items-center gap-2 sm:border-l sm:border-[#E8E1D1] sm:px-4">
                        <Users className="h-4 w-4 text-[#172033] shrink-0" />
                        <span className="font-semibold whitespace-nowrap tabular-nums">
                          {round.eligibleCount} Teams
                        </span>
                      </div>

                      <div className="flex items-center gap-2 sm:border-l sm:border-[#E8E1D1] sm:pl-4">
                        <Trophy className="h-4 w-4 text-[#172033] shrink-0" />
                        <span className="font-semibold whitespace-nowrap tabular-nums">
                          {round.advancedCount || 0} Advanced
                        </span>
                      </div>
                    </div>

                    {/* Bottom-Right Blue Quarter-Circle + Memphis Dot Matrix Accent */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 88 76"
                      fill="none"
                      className="pointer-events-none absolute bottom-0 right-0 h-[72px] w-[84px] select-none"
                    >
                      {[0, 1, 2, 3, 4].map((col) =>
                        [0, 1, 2, 3, 4].map((row) => (
                          <circle
                            key={`stage-dot-${round.id}-${col}-${row}`}
                            cx={18 + col * 11}
                            cy={10 + row * 11}
                            r="1.4"
                            fill="#172033"
                          />
                        ))
                      )}
                      <path d="M 88 76 L 44 76 A 44 44 0 0 1 88 32 Z" fill="#1769E8" />
                    </svg>
                  </div>

                  {/* Crisp Horizontal Divider + Bottom Action Bar */}
                  <div className="relative z-10 border-t border-[#E8E1D1] bg-[#FFFDF7] px-5 py-3.5 flex items-center justify-between gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedRound(round)}
                      className="h-9 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] hover:bg-[#FAF4E6] px-4 text-xs font-bold text-[#172033] gap-2 shadow-none"
                    >
                      <span>Stage Details</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAdvanceProgression(round)}
                        disabled={isSubmitting}
                        className="h-9 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] hover:bg-[#FAF4E6] px-3.5 text-xs font-bold text-[#172033] gap-1.5 shadow-none"
                      >
                        {isCompleted && <RefreshCw className="h-3.5 w-3.5" />}
                        <span>
                          {round.status === "upcoming"
                            ? "Start"
                            : round.status === "in_progress"
                            ? "Complete"
                            : "Reopen"}
                        </span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedRound(round);
                          handleOpenEditStage(round);
                        }}
                        className="h-9 w-9 p-0 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] shadow-none"
                        title="Edit Stage"
                        aria-label={`Edit ${round.name}`}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeleteStage(round)}
                        disabled={isSubmitting}
                        className="h-9 w-9 p-0 rounded-xl border-[#F04438] bg-[#FFFDF7] text-[#F04438] hover:bg-[#FEE2E2]/60 shadow-none"
                        title="Delete Stage"
                        aria-label={`Delete ${round.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage Details SlideOver */}
      <SlideOver
        isOpen={Boolean(selectedRound) && !isEditStageOpen}
        onClose={() => setSelectedRound(null)}
        title={selectedRound?.name || "Stage Progression"}
        subtitle={`Stage ${selectedRound?.order} • ${selectedRound?.eventTitle}`}
        widthClass="max-w-lg"
      >
        {selectedRound && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB]  p-4 space-y-2 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#858B93] ">
                Stage Evaluation Details
              </span>
              <p className="text-sm font-bold text-[#34383D]  capitalize">
                {selectedRound.status.replace("_", " ")} Evaluation
              </p>
              <div className="grid grid-cols-2 gap-2 pt-2 text-[#858B93] ">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[#858B93]">Venue</span>
                  <strong className="text-[#34383D] ">{selectedRound.venue}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[#858B93]">Sequence</span>
                  <strong className="text-[#34383D] ">Round {selectedRound.order}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[#858B93]">Eligible Participants</span>
                  <strong className="text-[#34383D] ">{selectedRound.eligibleCount}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-[#858B93]">Advanced to Next Round</span>
                  <strong className="text-[#34383D] ">{selectedRound.advancedCount || 0}</strong>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-[#E5E7E9] ">
              <Button
                variant="charcoal"
                className="flex-1 rounded-full text-xs font-semibold h-10 shadow-sm"
                onClick={() => handleAdvanceProgression(selectedRound)}
                disabled={isSubmitting}
              >
                {selectedRound.status === "upcoming"
                  ? "Activate Round (In Progress)"
                  : selectedRound.status === "in_progress"
                  ? "Conclude Stage & Advance Teams"
                  : "Reopen Stage"}
              </Button>
              <Button
                variant="outline"
                className="rounded-full text-xs font-semibold h-10 px-4"
                onClick={() => handleOpenEditStage(selectedRound)}
              >
                Edit
              </Button>
            </div>
          </div>
        )}
      </SlideOver>

      {/* Add Stage Drawer */}
      <SlideOver
        isOpen={isAddStageOpen}
        onClose={() => setIsAddStageOpen(false)}
        title="Add Competition Stage"
        subtitle={`Adding stage to ${selectedEvent?.title}`}
        widthClass="max-w-md"
      >
        <form onSubmit={handleCreateStage} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
              Stage Name *
            </label>
            <Input
              placeholder="e.g., Round 3 — Finals & Pitch Defense"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              className="h-10 text-xs"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
              Stage Venue
            </label>
            <Input
              placeholder="e.g., Main Stage Auditorium Hall A"
              value={stageVenue}
              onChange={(e) => setStageVenue(e.target.value)}
              className="h-10 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
                Eligible Count
              </label>
              <Input
                type="number"
                min="0"
                placeholder="10"
                value={stageEligible}
                onChange={(e) => setStageEligible(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
                Advanced Quota
              </label>
              <Input
                type="number"
                min="0"
                placeholder="0"
                value={stageAdvanced}
                onChange={(e) => setStageAdvanced(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E7E9]  flex items-center gap-3">
            <Button
              type="submit"
              variant="charcoal"
              disabled={isSubmitting}
              className="flex-1 rounded-full text-xs font-semibold h-10"
            >
              {isSubmitting ? "Saving..." : "Save Stage"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAddStageOpen(false)}
              className="rounded-full text-xs h-10 px-4"
            >
              Cancel
            </Button>
          </div>
        </form>
      </SlideOver>

      {/* Edit Stage Drawer */}
      <SlideOver
        isOpen={isEditStageOpen}
        onClose={() => setIsEditStageOpen(false)}
        title="Edit Competition Stage"
        subtitle={`Updating ${selectedRound?.name}`}
        widthClass="max-w-md"
      >
        <form onSubmit={handleUpdateStage} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
              Stage Name *
            </label>
            <Input
              placeholder="e.g., Round 1 — Idea Pitch & Wireframes"
              value={stageName}
              onChange={(e) => setStageName(e.target.value)}
              className="h-10 text-xs"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
              Stage Venue
            </label>
            <Input
              placeholder="e.g., Main Stage Auditorium"
              value={stageVenue}
              onChange={(e) => setStageVenue(e.target.value)}
              className="h-10 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
                Eligible Count
              </label>
              <Input
                type="number"
                min="0"
                value={stageEligible}
                onChange={(e) => setStageEligible(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#34383D]  block mb-1.5">
                Advanced Quota
              </label>
              <Input
                type="number"
                min="0"
                value={stageAdvanced}
                onChange={(e) => setStageAdvanced(e.target.value)}
                className="h-10 text-xs"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E5E7E9]  flex items-center gap-3">
            <Button
              type="submit"
              variant="charcoal"
              disabled={isSubmitting}
              className="flex-1 rounded-full text-xs font-semibold h-10"
            >
              {isSubmitting ? "Updating..." : "Update Stage"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsEditStageOpen(false)}
              className="rounded-full text-xs h-10 px-4"
            >
              Cancel
            </Button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
