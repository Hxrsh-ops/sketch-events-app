"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Users,
  ArrowUpRight,
  QrCode,
  Edit3,
  CheckCircle2,
  Clock,
  Search,
  X,
  AlertTriangle,
  Trophy,
  Loader2,
  Globe,
  Archive,
  Play,
  CheckCheck,
  ShieldAlert,
  Copy,
  Check,
  Share2,
  Trash2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AnimatedTabs } from "@/components/ui/animated-tabs";
import { ParticipantQrCode } from "@/components/ticket/participant-qr-code";
import { CustomSelect } from "@/components/ui/custom-select";
import { CustomDateTimePicker } from "@/components/ui/custom-datetime-picker";
import { SlideOver } from "@/components/ui/slide-over";
import { formatDate } from "@/lib/utils";
import { Participant, EventItem, AdminRole, Round, HeroCardConfig } from "@/types";
import { updateEventAction, setEventLifecycleAction, deleteEventAction } from "@/app/actions/event-actions";
import { toggleAttendanceAction } from "@/app/actions/participant-actions";
import { batchRedispatchPassesAction, enqueueDispatchAction } from "@/app/actions/communication-actions";

interface EventDetailClientProps {
  initialEvent: EventItem;
  initialAttendees: Participant[];
  initialRounds?: Round[];
  isPreview: boolean;
  currentUserRole?: AdminRole;
}

const MANAGEMENT_TABS = [
  { id: "overview", label: "Overview & Telemetry" },
  { id: "registrations", label: "Registrations & Passes" },
  { id: "capacity", label: "Capacity Control" },
  { id: "rounds", label: "Competition Stages" },
  { id: "communications", label: "Outbox & Passes" },
];

export default function EventDetailClient({
  initialEvent,
  initialAttendees,
  initialRounds = [],
  isPreview,
  currentUserRole,
}: EventDetailClientProps) {
  // Live Event state backed by server mutations
  const [event, setEvent] = useState<EventItem>(initialEvent);
  const [rounds, setRounds] = useState<Round[]>(initialRounds);
  const [activeTab, setActiveTab] = useState("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [registrationStatusFilter, setRegistrationStatusFilter] = useState("all");

  // Attendees list
  const [attendees, setAttendees] = useState<Participant[]>(initialAttendees);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);

  // Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editActionError, setEditActionError] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState({
    title: event.title,
    category: event.category,
    venue: event.venue,
    venueMode: event.venueMode,
    shortDescription: event.shortDescription,
    description: event.description,
    capacity: event.capacity,
    startDate: event.startDate,
    endDate: event.endDate,
    posterUrl: event.posterUrl || "",
    heroImage: event.heroImage || "",
    heroImageFocalPoint: event.heroImageFocalPoint || "center",
    directoryImage: event.directoryImage || "",
    directoryImageFocalPoint: event.directoryImageFocalPoint || "center",
    hasTeams: event.hasTeams,
    minTeamSize: event.minTeamSize || 2,
    maxTeamSize: event.maxTeamSize || 4,
    themeVariant: (event.heroCardConfig?.themeVariant || "editorial") as NonNullable<HeroCardConfig["themeVariant"]>,
  });

  // Capacity adjustment state
  const [tempCapacity, setTempCapacity] = useState(event.capacity);
  const [isSavingCapacity, setIsSavingCapacity] = useState(false);
  const [capacityFeedback, setCapacityFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Lifecycle change state
  const [isChangingLifecycle, setIsChangingLifecycle] = useState(false);
  const [lifecycleFeedback, setLifecycleFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Communications / re-dispatch modal state
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [broadcastSubject, setBroadcastSubject] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Pass Re-dispatch state
  const [isResendingPasses, setIsResendingPasses] = useState(false);
  const [redispatchFeedback, setRedispatchFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isResendingIndividual, setIsResendingIndividual] = useState(false);
  const [individualNotice, setIndividualNotice] = useState<string | null>(null);

  const handleBatchRedispatch = async () => {
    setIsResendingPasses(true);
    setRedispatchFeedback(null);
    try {
      const res = await batchRedispatchPassesAction({ eventId: event.id });
      if (res.success) {
        setRedispatchFeedback({
          type: "success",
          message: res.message || "Passes successfully queued and dispatched to confirmed attendees!",
        });
      } else {
        setRedispatchFeedback({
          type: "error",
          message: res.message || "Failed to re-dispatch passes.",
        });
      }
    } catch (err: any) {
      setRedispatchFeedback({
        type: "error",
        message: err?.message || "Unexpected failure during pass re-dispatch.",
      });
    } finally {
      setIsResendingPasses(false);
    }
  };

  const handleIndividualRedispatch = async (email: string) => {
    setIsResendingIndividual(true);
    setIndividualNotice(null);
    try {
      const res = await batchRedispatchPassesAction({ eventId: event.id, recipientEmail: email });
      if (res.success) {
        setIndividualNotice(`Pass re-sent to ${email}!`);
      } else {
        setIndividualNotice(`Failed: ${res.message}`);
      }
    } catch (err: any) {
      setIndividualNotice(`Failed: ${err?.message || "Error"}`);
    } finally {
      setIsResendingIndividual(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!broadcastSubject.trim()) {
      setRedispatchFeedback({ type: "error", message: "Subject line is required for broadcast." });
      return;
    }
    setIsSendingBroadcast(true);
    setRedispatchFeedback(null);
    try {
      const res = await enqueueDispatchAction({
        eventId: event.id,
        subject: broadcastSubject.trim(),
        audience: "all",
        bodyContent: broadcastBody.trim(),
      });
      if (res.success) {
        setRedispatchFeedback({
          type: "success",
          message: res.message || `Broadcast successfully dispatched to ${res.data?.enqueuedCount || event.registeredCount} attendees!`,
        });
        setBroadcastSubject("");
        setBroadcastBody("");
        setIsDispatchModalOpen(false);
      } else {
        setRedispatchFeedback({
          type: "error",
          message: res.message || "Failed to dispatch broadcast to attendees.",
        });
      }
    } catch (err: any) {
      setRedispatchFeedback({
        type: "error",
        message: err?.message || "Unexpected failure during broadcast dispatch.",
      });
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  // Delete modal state
  const router = useRouter();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteEvent = async () => {
    setIsDeletingEvent(true);
    setDeleteError(null);

    try {
      const res = await deleteEventAction({ id: event.id });
      if (!res.success) {
        setDeleteError(res.message);
        setIsDeletingEvent(false);
        return;
      }
      setIsDeleteModalOpen(false);
      router.push("/events");
    } catch (err: any) {
      setDeleteError(err.message || "Failed to delete event.");
      setIsDeletingEvent(false);
    }
  };

  const handleCopyEventLink = async () => {
    const publicUrl = `${window.location.origin}/e/${event.slug || event.id}`;

    // Native mobile share if supported
    if (typeof navigator !== "undefined" && navigator.share && /mobile|android|iphone/i.test(navigator.userAgent)) {
      try {
        await navigator.share({
          title: event.title,
          text: `Check out ${event.title} on SketchHUB`,
          url: publicUrl,
        });
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
        return;
      } catch {
        // User cancelled or share failed; proceed to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      const input = document.createElement("input");
      input.value = publicUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const percentFilled = Math.min(
    100,
    Math.round((event.registeredCount / event.capacity) * 100)
  );

  // Check-in toggle with authoritative Server Action integration & optimistic rollback
  const toggleCheckIn = async (participantId: string) => {
    const participant = attendees.find((p) => p.id === participantId);
    if (!participant) return;

    const isCurrentlyChecked = participant.attendanceStatus === "checked_in";
    const nextStatus: "checked_in" | "not_checked_in" = isCurrentlyChecked ? "not_checked_in" : "checked_in";
    const nowIso = nextStatus === "checked_in" ? new Date().toISOString() : undefined;

    // Optimistic UI update
    setAttendees((prev) =>
      prev.map((p) => {
        if (p.id === participantId) {
          const updated: Participant = {
            ...p,
            attendanceStatus: nextStatus,
            checkedInAt: nowIso,
          };
          if (selectedParticipant?.id === participantId) {
            setSelectedParticipant(updated);
          }
          return updated;
        }
        return p;
      })
    );

    try {
      const res = await toggleAttendanceAction({
        registrationIdOrUid: participant.registrationId || participant.id,
        eventId: event.id,
        targetStatus: nextStatus,
      });

      if (!res.success) {
        // Rollback optimistic state
        setAttendees((prev) =>
          prev.map((p) => (p.id === participantId ? participant : p))
        );
        if (selectedParticipant?.id === participantId) {
          setSelectedParticipant(participant);
        }
        alert(res.message || "Failed to update attendance.");
      }
    } catch (err: unknown) {
      console.error("[toggleCheckIn] Error:", err);
      // Rollback optimistic state
      setAttendees((prev) =>
        prev.map((p) => (p.id === participantId ? participant : p))
      );
      if (selectedParticipant?.id === participantId) {
        setSelectedParticipant(participant);
      }
    }
  };

  // ---------------------------------------------------------------------------
  // SERVER ACTION: Save Event Details (Slice 3.1 Persistence)
  // ---------------------------------------------------------------------------
  const handleSaveEventInfo = async () => {
    setIsSavingEdit(true);
    setEditActionError(null);

    try {
      const res = await updateEventAction({
        id: event.id,
        title: editFormData.title,
        category: editFormData.category,
        venue: editFormData.venue,
        venueMode: editFormData.venueMode,
        shortDescription: editFormData.shortDescription,
        description: editFormData.description,
        capacity: Number(editFormData.capacity),
        startDate: editFormData.startDate,
        endDate: editFormData.endDate,
        posterUrl: editFormData.posterUrl || null,
        heroImage: editFormData.heroImage || null,
        heroImageFocalPoint: editFormData.heroImageFocalPoint,
        directoryImage: editFormData.directoryImage || null,
        directoryImageFocalPoint: editFormData.directoryImageFocalPoint,
        hasTeams: editFormData.hasTeams,
        minTeamSize: editFormData.hasTeams ? Number(editFormData.minTeamSize) : null,
        maxTeamSize: editFormData.hasTeams ? Number(editFormData.maxTeamSize) : null,
        heroCardConfig: {
          ...(event.heroCardConfig || {}),
          themeVariant: editFormData.themeVariant,
        },
      });

      if (!res.success) {
        setEditActionError(res.message);
        setIsSavingEdit(false);
        return;
      }

      setEvent(res.data);
      setTempCapacity(res.data.capacity);
      setIsEditModalOpen(false);
      setIsSavingEdit(false);
    } catch (err: any) {
      setEditActionError(err.message || "An unexpected error occurred.");
      setIsSavingEdit(false);
    }
  };

  // ---------------------------------------------------------------------------
  // SERVER ACTION: Adjust Capacity (With Server Invariant Enforcement)
  // ---------------------------------------------------------------------------
  const handleUpdateCapacity = async () => {
    if (tempCapacity < 1) {
      setCapacityFeedback({ type: "error", message: "Capacity must be at least 1 seat." });
      return;
    }

    setIsSavingCapacity(true);
    setCapacityFeedback(null);

    const res = await updateEventAction({
      id: event.id,
      capacity: tempCapacity,
    });

    setIsSavingCapacity(false);

    if (!res.success) {
      setCapacityFeedback({ type: "error", message: res.message });
      return;
    }

    setEvent(res.data);
    setCapacityFeedback({
      type: "success",
      message: `Capacity successfully updated to ${res.data.capacity} seats.`,
    });
    setTimeout(() => setCapacityFeedback(null), 5000);
  };

  // ---------------------------------------------------------------------------
  // SERVER ACTION: Change Event Lifecycle (Draft -> Published -> Live -> etc.)
  // ---------------------------------------------------------------------------
  const handleSetLifecycle = async (newLifecycle: EventItem["lifecycle"]) => {
    setIsChangingLifecycle(true);
    setLifecycleFeedback(null);

    const res = await setEventLifecycleAction({
      id: event.id,
      lifecycle: newLifecycle,
    });

    setIsChangingLifecycle(false);

    if (!res.success) {
      setLifecycleFeedback({ type: "error", message: res.message });
      setTimeout(() => setLifecycleFeedback(null), 5000);
      return;
    }

    setEvent(res.data);
    setLifecycleFeedback({
      type: "success",
      message: `Event lifecycle status updated to "${newLifecycle.toUpperCase()}".`,
    });
    setTimeout(() => setLifecycleFeedback(null), 4000);
  };

  // Filtered Attendees list
  const filteredAttendees = attendees.filter((a) => {
    const matchesFilter =
      registrationStatusFilter === "all" ||
      (registrationStatusFilter === "checked_in" && a.attendanceStatus === "checked_in") ||
      (registrationStatusFilter === "pending" && a.attendanceStatus === "not_checked_in");
    const matchesSearch =
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.registrationId.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto min-w-0">
      {/* Top Breadcrumb & Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          href="/events"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Event Directory</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {/* Lifecycle Action Buttons */}
          {event.lifecycle === "draft" && (
            <Button
              variant="charcoal"
              size="sm"
              disabled={isChangingLifecycle}
              onClick={() => handleSetLifecycle("published")}
              className="rounded-full gap-1.5 text-xs font-semibold h-9 px-4 shadow-sm"
            >
              {isChangingLifecycle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
              <span>Publish Event</span>
            </Button>
          )}

          {event.lifecycle === "published" && (
            <Button
              variant="charcoal"
              size="sm"
              disabled={isChangingLifecycle}
              onClick={() => handleSetLifecycle("live")}
              className="rounded-full gap-1.5 text-xs font-semibold h-9 px-4 shadow-sm"
            >
              {isChangingLifecycle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              <span>Start Live Event</span>
            </Button>
          )}

          {event.lifecycle === "live" && (
            <Button
              variant="outline"
              size="sm"
              disabled={isChangingLifecycle}
              onClick={() => handleSetLifecycle("completed")}
              className="rounded-full border-[#E5E7E9]  gap-1.5 text-xs font-semibold h-9 px-3.5"
            >
              {isChangingLifecycle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
              <span>Complete Event</span>
            </Button>
          )}

          {event.lifecycle !== "archived" && (
            <Button
              variant="outline"
              size="sm"
              disabled={isChangingLifecycle}
              onClick={() => handleSetLifecycle("archived")}
              className="rounded-full border-[#E5E7E9]  gap-1.5 text-xs font-semibold h-9 px-3.5 text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3]"
            >
              {isChangingLifecycle ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
              <span>Archive</span>
            </Button>
          )}

          {/* Edit Event Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditFormData({
                title: event.title,
                category: event.category,
                venue: event.venue,
                venueMode: event.venueMode,
                shortDescription: event.shortDescription,
                description: event.description,
                capacity: event.capacity,
                startDate: event.startDate,
                endDate: event.endDate,
                posterUrl: event.posterUrl || "",
                heroImage: event.heroImage || "",
                heroImageFocalPoint: event.heroImageFocalPoint || "center",
                directoryImage: event.directoryImage || "",
                directoryImageFocalPoint: event.directoryImageFocalPoint || "center",
                hasTeams: event.hasTeams,
                minTeamSize: event.minTeamSize || 2,
                maxTeamSize: event.maxTeamSize || 4,
                themeVariant: (event.heroCardConfig?.themeVariant || "editorial") as NonNullable<HeroCardConfig["themeVariant"]>,
              });
              setEditActionError(null);
              setIsEditModalOpen(true);
            }}
            className="rounded-full border-[#E5E7E9]  gap-1.5 text-xs font-semibold h-9 px-3.5"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit Event</span>
          </Button>

          {/* Delete Event Button (Master Admin only) */}
          {currentUserRole === "master_admin" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setDeleteError(null);
                setIsDeleteModalOpen(true);
              }}
              className="rounded-full border-rose-200 text-rose-700 hover:bg-rose-50 hover:border-rose-300 gap-1.5 text-xs font-semibold h-9 px-3.5 transition-colors"
              title="Permanently delete this event"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Event</span>
            </Button>
          )}

          {/* Public Page & Copy Link Actions (Guarded: only published/live) */}
          {event.lifecycle === "published" || event.lifecycle === "live" ? (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyEventLink}
                className="rounded-full border-[#E5E7E9] gap-1.5 text-xs font-semibold h-9 px-3.5 bg-white hover:bg-[#F2F3F5] transition-colors"
                title="Copy public event link to clipboard"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-semibold">Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#656B73]" />
                    <span>Copy Event Link</span>
                  </>
                )}
              </Button>

              <Link href={`/e/${event.slug || event.id}`} target="_blank">
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full border-[#E5E7E9] gap-1.5 text-xs font-semibold h-9 px-3.5 bg-white hover:bg-[#F2F3F5]"
                  title="Open public event page in new tab"
                >
                  <span>Public Page</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <span
              title="Draft events cannot be accessed publicly until published"
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#E5E7E9] px-3 h-9 text-[11px] font-semibold text-[#858B93] cursor-not-allowed"
            >
              Public Page (Unpublished)
            </span>
          )}

          <Link href="/attendance">
            <Button
              variant="charcoal"
              size="sm"
              className="rounded-full gap-1.5 text-xs font-semibold h-9 px-4 shadow-sm"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Launch Desk Scanner</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* Lifecycle Feedback Alert */}
      {lifecycleFeedback && (
        <div
          role="alert"
          className={`rounded-xl p-3.5 text-xs font-semibold border flex items-center justify-between ${
            lifecycleFeedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
          }`}
        >
          <span>{lifecycleFeedback.message}</span>
          <button type="button" onClick={() => setLifecycleFeedback(null)} className="p-1 hover:opacity-75">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Event Header Banner Card */}
      <div className="overflow-hidden rounded-xl border border-[#E5E7E9]  bg-white shadow-sm">
        <div className="relative min-h-[200px] sm:min-h-[260px] w-full overflow-hidden bg-[#17191C]">
          <img
            src={event.heroImage || event.posterUrl || "/sketch-logo.png"}
            alt={event.title}
            style={{ objectPosition: event.heroImageFocalPoint || event.focalPoint || "center" }}
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#17191C] via-[#17191C]/40 to-transparent" />

          <div className="absolute top-4 left-4 flex items-center gap-2">
            <span className="rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#17191C] shadow-xs">
              {event.category}
            </span>
            <span className="rounded-md bg-[#17191C]/80 px-2.5 py-1 text-[11px] font-medium capitalize text-white/95 border border-white/15">
              {event.lifecycle}
            </span>
            {isPreview && (
              <span className="rounded-md bg-amber-500/20 px-2.5 py-1 text-[11px] font-medium text-amber-200 border border-amber-400/30">
                Preview
              </span>
            )}
          </div>

          <div className="absolute bottom-5 left-5 right-5 text-white space-y-1">
            <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-sm">
              {event.title}
            </h1>
            <p className="text-xs sm:text-sm text-white/80 line-clamp-1 max-w-2xl">
              {event.shortDescription || event.description}
            </p>
          </div>
        </div>

        {/* Quick Stats Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#F4F5F6] dark:divide-[#262A2E] border-b border-[#F4F5F6]  bg-[#F9FAFB]  text-xs">
          <div className="p-4 space-y-1">
            <span className="text-[#858B93]  text-[10px] font-bold uppercase">Schedule</span>
            <div className="font-bold text-[#34383D]  flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#858B93]" />
              <span className="truncate">{formatDate(event.startDate)}</span>
            </div>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[#858B93]  text-[10px] font-bold uppercase">Venue</span>
            <div className="font-bold text-[#34383D]  flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#858B93]" />
              <span className="truncate">{event.venue}</span>
            </div>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[#858B93]  text-[10px] font-bold uppercase">Capacity Meter</span>
            <div className="font-bold text-[#34383D]  flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#858B93]" />
              <span>{event.registeredCount} / {event.capacity} ({percentFilled}%)</span>
            </div>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-[#858B93]  text-[10px] font-bold uppercase">Desk Check-in</span>
            <div className="font-bold text-[#34383D]  flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#25292F] " />
              <span>{attendees.filter((a) => a.status !== "cancelled" && a.attendanceStatus === "checked_in").length} Checked In</span>
            </div>
          </div>
        </div>
      </div>

      {/* Management Navigation Tabs */}
      <div className="rounded-xl border border-[#E5E7E9]  bg-white p-3 shadow-sm overflow-x-auto">
        <AnimatedTabs
          tabs={MANAGEMENT_TABS}
          activeTab={activeTab}
          onChange={setActiveTab}
          layoutId="eventMgmtFilterPill"
        />
      </div>

      {/* Tab Panels */}
      <AnimatePresence mode="wait">
        {/* TAB 1: Overview & Telemetry */}
        {activeTab === "overview" && (
          <motion.div
            key="tab-overview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            {/* Left 7 Cols: Narrative & Configuration */}
            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-4">
                <h2 className="text-sm font-bold text-[#34383D] ">Event Specification</h2>
                <p className="text-xs text-[#858B93]  leading-relaxed">
                  {event.description || "No detailed description provided."}
                </p>

                <div className="pt-3 border-t border-[#F4F5F6]  grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#858B93]  block text-[10px] uppercase font-bold">Participation Mode</span>
                    <p className="font-semibold text-[#34383D]  capitalize">
                      {event.hasTeams ? `Team-Based (${event.minTeamSize ?? 2}-${event.maxTeamSize ?? 4} Members)` : "Individual Registrations"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#858B93]  block text-[10px] uppercase font-bold">Competition Stages</span>
                    <p className="font-semibold text-[#34383D] ">{event.hasRounds ? "Multi-Stage Progression Active" : "Single Unified Session"}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F4F5F6]  grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#858B93]  block text-[10px] uppercase font-bold">Venue Mode</span>
                    <p className="font-semibold text-[#34383D]  capitalize">{event.venueMode}</p>
                  </div>
                  <div>
                    <span className="text-[#858B93]  block text-[10px] uppercase font-bold">Public URL Slug</span>
                    <p className="font-mono text-xs text-[#34383D]  truncate">/e/{event.slug}</p>
                  </div>
                </div>
              </div>

              {/* Registration Capacity Progress Bar */}
              <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[#34383D] ">Registration Velocity</h3>
                    <p className="text-xs text-[#858B93] ">
                      {Math.max(0, event.capacity - event.registeredCount)} seats remaining until automatic closing.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#34383D] ">{percentFilled}% Filled</span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EAECEF] ">
                  <div
                    style={{ width: `${percentFilled}%` }}
                    className={`h-full rounded-full transition-all duration-500 ${
                      percentFilled >= 90 ? "bg-[#25292F] dark:bg-[#E8EAED]" : "bg-[#989EA7] dark:bg-[#656B73]"
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Operational Checklist & Fast CTAs */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-[#34383D] ">Operational Checklist</h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F9FAFB]  border border-[#F4F5F6] ">
                    <span className="font-medium text-[#34383D] ">Server-Side Invariants Active</span>
                    <CheckCircle2 className="h-4 w-4 text-[#25292F] " />
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F9FAFB]  border border-[#F4F5F6] ">
                    <span className="font-medium text-[#34383D] ">Check-in Terminal Configured</span>
                    <CheckCircle2 className="h-4 w-4 text-[#25292F] " />
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F9FAFB]  border border-[#F4F5F6] ">
                    <span className="font-medium text-[#34383D] ">Attendance Ledger Active</span>
                    <CheckCircle2 className="h-4 w-4 text-[#25292F] " />
                  </div>
                </div>

                <div className="pt-2">
                  <Link href="/attendance">
                    <Button variant="charcoal" className="w-full rounded-full text-xs font-semibold h-10 shadow-sm gap-2">
                      <QrCode className="h-4 w-4" />
                      <span>Open Live Gate Scanner</span>
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 2: Registrations & Passes */}
        {activeTab === "registrations" && (
          <motion.div
            key="tab-registrations"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="space-y-4"
          >
            {/* Search & Filter Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[#E5E7E9]  bg-white p-3.5 shadow-sm">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRegistrationStatusFilter("all")}
                  aria-pressed={registrationStatusFilter === "all"}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#25292F] dark:focus-visible:ring-[#E8EAED] ${
                    registrationStatusFilter === "all"
                      ? "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315]"
                      : "bg-[#F6F7F8]  text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3]"
                  }`}
                >
                  All ({attendees.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRegistrationStatusFilter("checked_in")}
                  aria-pressed={registrationStatusFilter === "checked_in"}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#25292F] dark:focus-visible:ring-[#E8EAED] ${
                    registrationStatusFilter === "checked_in"
                      ? "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315]"
                      : "bg-[#F6F7F8]  text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3]"
                  }`}
                >
                  Checked In ({attendees.filter((a) => a.status !== "cancelled" && a.attendanceStatus === "checked_in").length})
                </button>
                <button
                  type="button"
                  onClick={() => setRegistrationStatusFilter("pending")}
                  aria-pressed={registrationStatusFilter === "pending"}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#25292F] dark:focus-visible:ring-[#E8EAED] ${
                    registrationStatusFilter === "pending"
                      ? "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315]"
                      : "bg-[#F6F7F8]  text-[#858B93]  hover:text-[#34383D] dark:hover:text-[#F1F2F3]"
                  }`}
                >
                  Pending ({attendees.filter((a) => a.attendanceStatus === "not_checked_in").length})
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#858B93] " />
                <input
                  type="text"
                  placeholder="Search attendees..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-full rounded-full border border-[#E5E7E9]  bg-[#F6F7F8]  pl-8 pr-3 text-xs text-[#34383D]  placeholder:text-[#858B93] dark:placeholder:text-[#858B93] focus:bg-white dark:focus:bg-[#1B1E21] focus:outline-none focus:ring-1 focus:ring-[#25292F] dark:focus:ring-[#E8EAED]"
                />
              </div>
            </div>

            {/* Registrations Data Table */}
            <div className="overflow-hidden rounded-xl border border-[#E5E7E9]  bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7E9]  bg-[#F9FAFB]  text-[11px] font-semibold text-[#858B93] ">
                    <tr>
                      <th className="py-3.5 pl-5 pr-4">Attendee</th>
                      <th className="px-4 py-3.5">Registration ID</th>
                      <th className="px-4 py-3.5">Department</th>
                      <th className="px-4 py-3.5">Team</th>
                      <th className="px-4 py-3.5">Desk Status</th>
                      <th className="px-4 py-3.5 text-right pr-5">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F5F6] dark:divide-[#262A2E]">
                    {filteredAttendees.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#858B93] ">
                          No attendee registrations match your query.
                        </td>
                      </tr>
                    ) : (
                      filteredAttendees.map((p) => {
                        const isCheckedIn = p.attendanceStatus === "checked_in";

                        return (
                          <tr
                            key={p.id}
                            tabIndex={0}
                            role="button"
                            aria-label={`View participant details for ${p.name}`}
                            onClick={() => setSelectedParticipant(p)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedParticipant(p);
                              }
                            }}
                            className="group cursor-pointer hover:bg-[#F6F7F8] dark:hover:bg-[#22262A] transition-colors focus-visible:outline-none focus-visible:bg-[#F6F7F8] dark:focus-visible:bg-[#22262A] focus-visible:ring-1 focus-visible:ring-[#25292F] dark:focus-visible:ring-[#E8EAED]"
                          >
                            <td className="py-3.5 pl-5 pr-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#25292F] dark:bg-[#30353A] text-white  font-bold text-[9px]">
                                  {p.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <p className="text-[15px] font-semibold text-[#34383D]  group-hover:underline tracking-[-0.01em] leading-snug">{p.name}</p>
                                  <p className="font-sans text-[12.5px] font-normal text-[#858B93]  truncate max-w-[210px] mt-0.5" title={p.email}>{p.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[11px] tabular-nums tracking-tight text-[#7D858F]  whitespace-nowrap select-all font-medium">
                              {p.registrationId}
                            </td>
                            <td className="px-4 py-3.5 text-[13px] text-[#858B93] ">
                              {p.department || "General"} {p.year ? `(${p.year})` : ""}
                            </td>
                            <td className="px-4 py-3.5 text-[13px] text-[#858B93] ">
                              {p.teamName || <span className="text-[#858B93]  italic">Individual</span>}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  isCheckedIn ? "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315]" : "bg-[#EAECEF]  text-[#858B93] "
                                }`}
                              >
                                {isCheckedIn ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                                <span>{isCheckedIn ? "Checked In" : "Pending"}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right pr-5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => toggleCheckIn(p.id)}
                                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition-all ${
                                  isCheckedIn
                                    ? "border border-[#E5E7E9]  bg-white text-[#858B93]  hover:bg-[#F6F7F8] dark:hover:bg-[#151719]"
                                    : "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315] hover:bg-[#17191C] dark:hover:bg-white"
                                }`}
                              >
                                {isCheckedIn ? "Undo" : "Check In"}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 3: Capacity Control */}
        {activeTab === "capacity" && (
          <motion.div
            key="tab-capacity"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="max-w-2xl space-y-5"
          >
            <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-5">
              <div>
                <h3 className="text-base font-bold text-[#34383D] ">Adjust Event Capacity</h3>
                <p className="text-xs text-[#858B93]  mt-0.5">
                  Update maximum available seats. When registrations reach capacity, public forms will display &quot;Registration Full&quot;.
                </p>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-semibold text-[#34383D]  block">
                  Total Seat Limit
                </label>
                <div className="flex gap-3">
                  <Input
                    type="number"
                    min={1}
                    value={tempCapacity}
                    onChange={(e) => setTempCapacity(Number(e.target.value))}
                    className="max-w-xs"
                  />
                  <Button
                    variant="charcoal"
                    disabled={isSavingCapacity}
                    onClick={handleUpdateCapacity}
                    className="rounded-full text-xs font-semibold px-5"
                  >
                    {isSavingCapacity ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      "Save Capacity"
                    )}
                  </Button>
                </div>

                {tempCapacity < event.registeredCount && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Capacity Invariant Warning:</strong>
                      <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                        The requested limit ({tempCapacity}) is strictly less than current confirmed registrations ({event.registeredCount}). The server security policy will reject reducing capacity below active attendees.
                      </p>
                    </div>
                  </div>
                )}

                {capacityFeedback && (
                  <div
                    className={`rounded-xl border p-3 text-xs font-semibold ${
                      capacityFeedback.type === "success"
                        ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                        : "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
                    }`}
                  >
                    {capacityFeedback.message}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 4: Competition Stages */}
        {activeTab === "rounds" && (
          <motion.div
            key="tab-rounds"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="space-y-5"
          >
            {event.hasRounds || rounds.length > 0 ? (
              <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-[#E5E7E9]  pb-3">
                  <div>
                    <h3 className="text-base font-bold text-[#34383D] ">Competition Stages</h3>
                    <p className="text-xs text-[#858B93] ">
                      Multi-round progression pipeline for {event.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#EAECEF]  px-3 py-1 text-xs font-semibold text-[#25292F] ">
                      {rounds.filter((r) => r.status === "completed").length} of {rounds.length} Completed
                    </span>
                    <Link href="/rounds">
                      <Button variant="outline" size="sm" className="rounded-full text-xs font-semibold h-8 px-3">
                        Manage Stages
                      </Button>
                    </Link>
                  </div>
                </div>

                {rounds.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {rounds.map((round) => (
                      <div
                        key={round.id}
                        className="rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB]  p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#25292F] dark:bg-[#30353A] text-white  text-xs font-bold">
                            {round.order}
                          </span>
                          <span className="text-[9px] font-bold uppercase rounded-full bg-[#EAECEF]  px-2 py-0.5 text-[#34383D] ">
                            {round.status.replace("_", " ")}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-[#34383D] ">{round.name}</h4>
                        <div className="text-[11px] text-[#858B93]  space-y-1">
                          <p>Venue: <strong className="text-[#34383D] ">{round.venue}</strong></p>
                          <p>Eligible: <strong className="text-[#34383D] ">{round.eligibleCount}</strong></p>
                          <p>Quota: <strong className="text-[#34383D] ">{round.advancedCount || 0} Teams Advance</strong></p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#E5E7E9]  p-6 text-center space-y-2">
                    <p className="text-xs text-[#858B93] ">
                      Multi-stage pipeline is enabled, but no rounds have been configured yet.
                    </p>
                    <Link href="/rounds">
                      <Button variant="charcoal" size="sm" className="rounded-full text-xs font-semibold h-8 px-4">
                        Add First Stage
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E5E7E9]  bg-white p-8 text-center space-y-3">
                <Trophy className="mx-auto h-8 w-8 text-[#858B93] " />
                <h3 className="text-sm font-bold text-[#34383D] ">Single-Stage Event</h3>
                <p className="text-xs text-[#858B93]  max-w-md mx-auto">
                  This event is configured as a single continuous session without progressive elimination rounds.
                </p>
                <Link href="/rounds">
                  <Button variant="outline" size="sm" className="rounded-full text-xs font-semibold h-8 px-4">
                    Configure Multi-Stage Pipeline
                  </Button>
                </Link>
              </div>
            )}
          </motion.div>
        )}

        {/* TAB 5: Outbox & Passes */}
        {activeTab === "communications" && (
          <motion.div
            key="tab-communications"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="space-y-5 max-w-2xl"
          >
            <div className="rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#34383D] ">Event Communications & Re-dispatch</h3>
                <p className="text-xs text-[#858B93] ">
                  Trigger batch pass re-dispatches or compose operational updates to attendees.
                </p>
              </div>

              {redispatchFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
                    redispatchFeedback.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300"
                      : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300"
                  }`}
                >
                  <span>{redispatchFeedback.message}</span>
                  <button
                    onClick={() => setRedispatchFeedback(null)}
                    className="ml-2 text-current opacity-70 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between p-3.5 rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB] ">
                  <div>
                    <h4 className="text-xs font-bold text-[#34383D] ">Batch QR Pass Re-dispatch</h4>
                    <p className="text-[11px] text-[#858B93] ">Re-send signed passes to all {event.registeredCount} confirmed attendees.</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isResendingPasses}
                    className="rounded-full border-[#E5E7E9] text-xs font-semibold"
                    onClick={handleBatchRedispatch}
                  >
                    {isResendingPasses ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        <span>Dispatching...</span>
                      </>
                    ) : (
                      "Re-send Passes"
                    )}
                  </Button>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB] ">
                  <div>
                    <h4 className="text-xs font-bold text-[#34383D] ">Operational Announcement</h4>
                    <p className="text-[11px] text-[#858B93] ">Send venue directions or schedule reminder.</p>
                  </div>
                  <Button
                    variant="charcoal"
                    size="sm"
                    className="rounded-full text-xs font-semibold shadow-sm"
                    onClick={() => setIsDispatchModalOpen(true)}
                  >
                    Compose Update
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SlideOver Drawer for Participant Pass Inspector */}
      <SlideOver
        isOpen={!!selectedParticipant}
        onClose={() => setSelectedParticipant(null)}
        title="Participant Pass Detail"
        subtitle={selectedParticipant?.registrationId}
      >
        {selectedParticipant && (
          <div className="space-y-6">
            <div className="overflow-hidden rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB]  p-5 text-center space-y-4">
              <div className="flex justify-between items-center border-b border-[#E5E7E9]  pb-3 text-left">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#858B93] ">SKETCH PASS</span>
                  <p className="font-mono text-xs font-bold text-[#34383D] ">{selectedParticipant.registrationId}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase ${
                    selectedParticipant.attendanceStatus === "checked_in" ? "bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315]" : "bg-[#EAECEF]  text-[#34383D] "
                  }`}
                >
                  {selectedParticipant.attendanceStatus === "checked_in" ? "Verified" : "Valid Ticket"}
                </span>
              </div>

              <div className="my-3 flex flex-col items-center justify-center rounded-xl bg-white p-4 border border-[#E5E7E9] ">
                <ParticipantQrCode
                  value={selectedParticipant.qrCredentialId || selectedParticipant.registrationId}
                  size={136}
                />
                <span className="mt-2 font-mono text-[10px] text-[#858B93] ">
                  {selectedParticipant.qrCredentialId}
                </span>
              </div>

              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-[#34383D] ">{selectedParticipant.name}</h3>
                <p className="text-xs text-[#858B93] ">{selectedParticipant.email}</p>
                <p className="text-[11px] text-[#858B93] ">
                  {selectedParticipant.department || "General"} {selectedParticipant.year ? `• ${selectedParticipant.year}` : ""}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                variant={selectedParticipant.attendanceStatus === "checked_in" ? "outline" : "charcoal"}
                className="w-full h-10 rounded-full text-xs font-semibold"
                onClick={() => toggleCheckIn(selectedParticipant.id)}
              >
                {selectedParticipant.attendanceStatus === "checked_in" ? "Undo Check-in" : "Mark as Checked In"}
              </Button>

              <Button
                variant="outline"
                className="w-full h-10 rounded-full text-xs font-semibold border-[#E5E7E9]"
                disabled={isResendingIndividual}
                onClick={() => handleIndividualRedispatch(selectedParticipant.email)}
              >
                {isResendingIndividual ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    <span>Re-sending...</span>
                  </>
                ) : (
                  <span>Re-send Pass to this Attendee</span>
                )}
              </Button>

              {individualNotice && (
                <p className="text-[11px] text-center font-medium text-emerald-600 dark:text-emerald-400">
                  {individualNotice}
                </p>
              )}
            </div>
          </div>
        )}
      </SlideOver>

      {/* Edit Event Information Dialog / Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-2xl space-y-4 text-[#172033]">
            <div className="flex items-center justify-between border-b border-[#E8E1D1] pb-3">
              <h3 className="text-base font-black text-[#172033]">Edit Event Configuration</h3>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="rounded-full p-1 text-[#858B93]  hover:bg-[#F6F7F8] dark:hover:bg-[#151719]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editActionError && (
              <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200">
                {editActionError}
              </div>
            )}

            <div className="space-y-3.5 text-xs max-h-[65vh] overflow-y-auto pr-1">
              <div>
                <label className="text-xs font-semibold text-[#34383D]  block mb-1">Event Title *</label>
                <Input
                  value={editFormData.title}
                  onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <CustomSelect
                  label="Category"
                  options={[
                    { value: "Design", label: "Design" },
                    { value: "Workshop", label: "Workshop" },
                    { value: "Hackathon", label: "Hackathon" },
                    { value: "Conference", label: "Conference" },
                    { value: "Exhibition", label: "Exhibition" },
                    { value: "Social", label: "Social" },
                  ]}
                  value={editFormData.category}
                  onChange={(val) => setEditFormData({ ...editFormData, category: val as EventItem["category"] })}
                />

                <div>
                  <label className="text-xs font-semibold text-[#34383D]  block mb-1">Max Capacity</label>
                  <Input
                    type="number"
                    value={editFormData.capacity}
                    onChange={(e) => setEditFormData({ ...editFormData, capacity: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#34383D]  block mb-1">Venue Location</label>
                  <Input
                    value={editFormData.venue}
                    onChange={(e) => setEditFormData({ ...editFormData, venue: e.target.value })}
                  />
                </div>

                <CustomSelect
                  label="Venue Mode"
                  options={[
                    { value: "in-person", label: "In-Person" },
                    { value: "online", label: "Online" },
                    { value: "hybrid", label: "Hybrid" },
                  ]}
                  value={editFormData.venueMode}
                  onChange={(val) => setEditFormData({ ...editFormData, venueMode: val as any })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CustomDateTimePicker
                  label="Start Date & Time"
                  value={editFormData.startDate}
                  onChange={(val) => setEditFormData({ ...editFormData, startDate: val })}
                />

                <CustomDateTimePicker
                  label="End Date & Time"
                  value={editFormData.endDate}
                  onChange={(val) => setEditFormData({ ...editFormData, endDate: val })}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#34383D]  block mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={editFormData.shortDescription}
                  onChange={(e) => setEditFormData({ ...editFormData, shortDescription: e.target.value })}
                  className="w-full rounded-xl border border-[#E5E7E9]  bg-white  p-2.5 text-xs text-[#34383D]  focus:outline-none focus:ring-1 focus:ring-[#25292F] dark:focus:ring-[#E8EAED]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#34383D]  block mb-1">Full Description</label>
                <textarea
                  rows={4}
                  value={editFormData.description}
                  onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                  className="w-full rounded-xl border border-[#E5E7E9]  bg-white  p-2.5 text-xs text-[#34383D]  focus:outline-none focus:ring-1 focus:ring-[#25292F] dark:focus:ring-[#E8EAED]"
                />
              </div>

              {/* Public Page Theme Selector */}
              <div className="pt-2 border-t border-[#E8E1D1] space-y-2.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5C6475] block">
                  Public Page Theme
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {([
                    {
                      id: "editorial" as const,
                      name: "Clean Editorial",
                      swatches: ["#17191C", "#FFFFFF", "#656B73"],
                    },
                    {
                      id: "retro_flowfest" as const,
                      name: "Retro FlowFest",
                      swatches: ["#FF6B35", "#FFFDF7", "#121212"],
                    },
                    {
                      id: "petal_pop_memphis" as const,
                      name: "Petal Pop × Memphis",
                      swatches: ["#FFD600", "#1769E8", "#F04438"],
                    },
                  ]).map((opt) => {
                    const isSelected = editFormData.themeVariant === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setEditFormData({ ...editFormData, themeVariant: opt.id })
                        }
                        className={`flex flex-col text-left rounded-xl p-2.5 transition-colors ${
                          isSelected
                            ? "bg-[#FFFBE6] border-[1.5px] border-[#FFD600]"
                            : "bg-[#FFFDF7] border border-[#DDD6C5] hover:border-[#C9C0AC]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <div className="flex items-center gap-1">
                            {opt.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="h-3 w-3 rounded-full border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {isSelected && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#172033] text-[#FFFDF7]">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-extrabold text-[#172033] leading-tight">
                          {opt.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Independent Artwork Controls */}
              <div className="pt-2 border-t border-[#E8E1D1] space-y-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#858B93]  block">Artwork & Focal Points</span>

                <div>
                  <label className="text-xs font-semibold text-[#34383D]  block mb-1">Hero Image URL</label>
                  <Input
                    placeholder="https://..."
                    value={editFormData.heroImage}
                    onChange={(e) => setEditFormData({ ...editFormData, heroImage: e.target.value })}
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#34383D]  block mb-1">Directory Card Image URL</label>
                  <Input
                    placeholder="https://..."
                    value={editFormData.directoryImage}
                    onChange={(e) => setEditFormData({ ...editFormData, directoryImage: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E5E7E9] ">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full text-xs font-semibold"
                onClick={() => setIsEditModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="charcoal"
                size="sm"
                disabled={isSavingEdit}
                className="rounded-full text-xs font-semibold shadow-sm px-4"
                onClick={handleSaveEventInfo}
              >
                {isSavingEdit ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    <span>Saving...</span>
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Broadcast Announcement Modal */}
      {isDispatchModalOpen && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#E5E7E9]  bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E7E9]  pb-3">
              <h3 className="text-base font-bold text-[#34383D] ">Broadcast Event Update</h3>
              <button
                type="button"
                onClick={() => setIsDispatchModalOpen(false)}
                className="rounded-full p-1 text-[#858B93]  hover:bg-[#F6F7F8] dark:hover:bg-[#151719]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-[#858B93] ">
                Recipient Count: <strong className="text-[#34383D] ">{event.registeredCount} Confirmed Attendees</strong>
              </p>

              <div>
                <label className="text-xs font-semibold text-[#34383D]  block mb-1">Subject</label>
                <Input
                  placeholder="e.g. Schedule Update for Tomorrow"
                  value={broadcastSubject}
                  onChange={(e) => setBroadcastSubject(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#34383D]  block mb-1">Message Content</label>
                <textarea
                  rows={4}
                  placeholder="Enter announcement details..."
                  value={broadcastBody}
                  onChange={(e) => setBroadcastBody(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7E9]  bg-white  p-2.5 text-xs text-[#34383D]  focus:outline-none focus:ring-1 focus:ring-[#25292F] dark:focus:ring-[#E8EAED]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E5E7E9] ">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full text-xs font-semibold"
                onClick={() => setIsDispatchModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="charcoal"
                size="sm"
                className="rounded-full text-xs font-semibold shadow-sm px-4"
                disabled={isSendingBroadcast || !broadcastSubject.trim()}
                onClick={handleSendBroadcast}
              >
                {isSendingBroadcast ? "Dispatching..." : "Send Broadcast"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Event Deletion Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xl space-y-4 text-zinc-900 dark:text-zinc-100">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900 dark:text-white">Delete Event</h3>
                <p className="text-xs text-zinc-500">This action cannot be undone.</p>
              </div>
            </div>

            <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-2">
              <p>
                Are you sure you want to permanently delete <strong>&quot;{event.title}&quot;</strong>?
              </p>
              {event.registeredCount > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800 text-[11px] leading-relaxed">
                  ⚠️ <strong>Warning:</strong> This event currently has {event.registeredCount} registration(s). Deleting it will permanently purge all participant passes, tickets, and check-in records.
                </div>
              )}
            </div>

            {deleteError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <Button
                variant="outline"
                size="sm"
                disabled={isDeletingEvent}
                onClick={() => setIsDeleteModalOpen(false)}
                className="rounded-lg text-xs"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={isDeletingEvent}
                onClick={handleDeleteEvent}
                className="rounded-lg text-xs font-semibold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
              >
                {isDeletingEvent ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span>{isDeletingEvent ? "Deleting..." : "Confirm & Delete"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
