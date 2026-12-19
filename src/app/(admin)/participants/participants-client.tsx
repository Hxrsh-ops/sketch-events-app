"use client";

import { useState } from "react";
import {
  Search,
  CheckCircle2,
  Clock,
  Mail,
  Phone,
  Download,
  Copy,
  Check,
  Eye,
  Undo2,
  Users,
  FileText,
  AlertTriangle,
  RefreshCw,
  UserX,
  Trophy,
  Ticket,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { SlideOver } from "@/components/ui/slide-over";
import {
  MemphisHeroBanner,
  MemphisFilterPill,
  KpiMetricCard,
} from "@/components/theme/memphis-ui";
import { ParticipantQrCode } from "@/components/ticket/participant-qr-code";
import { Participant, EventItem, AwardTier } from "@/types";
import { formatDate } from "@/lib/utils";
import { toggleAttendanceAction, cancelRegistrationAction } from "@/app/actions/participant-actions";
import { assignParticipantAwardAction } from "@/app/actions/winner-actions";

interface ParticipantsClientProps {
  initialParticipants: Participant[];
  initialEvents: EventItem[];
  isPreview: boolean;
  initialError?: string | null;
}

export default function ParticipantsClient({
  initialParticipants,
  initialEvents,
  isPreview,
  initialError,
}: ParticipantsClientProps) {
  const [participants, setParticipants] = useState<Participant[]>(initialParticipants);
  const [activeTab, setActiveTab] = useState("all");
  const [selectedEventId, setSelectedEventId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isUpdatingAttendance, setIsUpdatingAttendance] = useState(false);
  const [isCancellingReg, setIsCancellingReg] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSavingAward, setIsSavingAward] = useState(false);
  const [awardNotice, setAwardNotice] = useState<string | null>(null);
  const [awardTierDraft, setAwardTierDraft] = useState<string>("");
  const [awardLabelDraft, setAwardLabelDraft] = useState<string>("");

  const handleSelectParticipant = (p: Participant) => {
    setSelectedParticipant(p);
    setAwardTierDraft(p.awardTier || "");
    setAwardLabelDraft(p.awardLabel || "");
    setAwardNotice(null);
  };

  const handleSaveParticipantAward = async () => {
    if (!selectedParticipant || isSavingAward) return;
    setIsSavingAward(true);
    setAwardNotice(null);
    setActionError(null);
    try {
      const tier = awardTierDraft ? (awardTierDraft as AwardTier) : null;
      const res = await assignParticipantAwardAction({
        participantId: selectedParticipant.id,
        eventId: selectedParticipant.eventId,
        awardTier: tier,
        awardLabel: tier ? awardLabelDraft.trim() || null : null,
      });
      if (!res.success) {
        setActionError(res.message);
        return;
      }
      setParticipants((prev) =>
        prev.map((p) =>
          p.id === selectedParticipant.id
            ? { ...p, awardTier: res.data.awardTier, awardLabel: res.data.awardLabel }
            : p
        )
      );
      setSelectedParticipant((prev) =>
        prev ? { ...prev, awardTier: res.data.awardTier, awardLabel: res.data.awardLabel } : null
      );
      setAwardLabelDraft(res.data.awardLabel || "");
      setAwardNotice(res.message || "Saved award.");
    } finally {
      setIsSavingAward(false);
    }
  };

  // Copy Registration ID to clipboard
  const handleCopyId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // Toggle Check In via Server Action
  const handleToggleCheckIn = async (participant: Participant, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (isUpdatingAttendance) return;

    setIsUpdatingAttendance(true);
    setActionError(null);

    const nextStatus = participant.attendanceStatus === "checked_in" ? "not_checked_in" : "checked_in";

    try {
      const res = await toggleAttendanceAction({
        registrationIdOrUid: participant.registrationId || participant.id,
        targetStatus: nextStatus,
        eventId: participant.eventId,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      // Update state locally with authoritative response
      const updatedStatus = res.data.attendanceStatus;
      const updatedCheckedInAt = res.data.checkedInAt;

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.id || p.registrationId === participant.registrationId) {
            return {
              ...p,
              attendanceStatus: updatedStatus,
              checkedInAt: updatedCheckedInAt,
            };
          }
          return p;
        })
      );

      if (selectedParticipant && (selectedParticipant.id === participant.id || selectedParticipant.registrationId === participant.registrationId)) {
        setSelectedParticipant((prev) =>
          prev
            ? {
                ...prev,
                attendanceStatus: updatedStatus,
                checkedInAt: updatedCheckedInAt,
              }
            : null
        );
      }
    } catch (err: any) {
      setActionError(err.message || "Failed to update attendance status");
    } finally {
      setIsUpdatingAttendance(false);
    }
  };

  // Cancel Registration via Server Action
  const handleCancelRegistration = async (participant: Participant) => {
    setIsCancellingReg(true);
    setActionError(null);

    try {
      const res = await cancelRegistrationAction({
        registrationId: participant.registrationId || participant.id,
        eventId: participant.eventId,
      });

      if (!res.success) {
        setActionError(res.message);
        return;
      }

      setParticipants((prev) =>
        prev.map((p) =>
          p.id === participant.id || p.registrationId === participant.registrationId
            ? { ...p, status: "cancelled", attendanceStatus: "not_checked_in" }
            : p
        )
      );

      if (selectedParticipant) {
        setSelectedParticipant((prev) =>
          prev ? { ...prev, status: "cancelled", attendanceStatus: "not_checked_in" } : null
        );
      }
      setConfirmCancelId(null);
    } catch (err: any) {
      setActionError(err.message || "Failed to cancel registration");
    } finally {
      setIsCancellingReg(false);
    }
  };

  // Export Filtered CSV
  const handleExportCsv = () => {
    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const headers = [
      "Registration ID",
      "Full Name",
      "Email Address",
      "Phone",
      "Registered Date",
      "Event Title",
      "Department",
      "Year",
      "Team Name",
      "Registration Status",
      "Attendance Status",
      "Checked-In Timestamp",
    ];

    const rows = filteredParticipants.map((p) => [
      escapeCsv(p.registrationId),
      escapeCsv(p.name),
      escapeCsv(p.email),
      escapeCsv(p.phone || "N/A"),
      escapeCsv(p.registeredAt),
      escapeCsv(p.eventTitle),
      escapeCsv(p.department || "General"),
      escapeCsv(p.year || "N/A"),
      escapeCsv(p.teamName || "Individual"),
      escapeCsv(p.status),
      escapeCsv(p.attendanceStatus),
      escapeCsv(p.checkedInAt || "N/A"),
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sketch_attendees_${selectedEventId}_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredParticipants = participants.filter((p) => {
    const matchesEvent = selectedEventId === "all" || p.eventId === selectedEventId;
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "checked_in" && p.attendanceStatus === "checked_in") ||
      (activeTab === "registered" && p.attendanceStatus === "not_checked_in");
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.registrationId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.eventTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.department && p.department.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.teamName && p.teamName.toLowerCase().includes(searchQuery.toLowerCase()));

    return matchesEvent && matchesTab && matchesSearch;
  });

  const activeParticipantsList = participants.filter((p) => p.status !== "cancelled");
  const totalAttendees = activeParticipantsList.length;
  const checkedInTotal = activeParticipantsList.filter((p) => p.attendanceStatus === "checked_in").length;
  const pendingTotal = totalAttendees - checkedInTotal;

  const eventOptions = [
    { value: "all", label: "All Events Combined" },
    ...initialEvents.map((e) => ({ value: e.id, label: e.title })),
  ];

  const filterTabs = [
    { id: "all", label: "All", count: filteredParticipants.length },
    { id: "registered", label: "Pending Arrival" },
    { id: "checked_in", label: "Checked In" },
  ];

  if (initialError) {
    return (
      <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto min-w-0">
        <div className="rounded-xl border border-[#E5E7E9] bg-[#F6F7F8] p-8 text-center shadow-xs max-w-xl mx-auto space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-white border border-[#E5E7E9] text-[#777E86]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-semibold text-[#34383D]">
              Database Infrastructure Failure
            </h1>
            <p className="text-xs text-[#858B93] leading-relaxed">
              Failed to load attendee records from database:
            </p>
            <div className="rounded-lg border border-[#E5E7E9] bg-white p-3 text-xs font-mono text-[#34383D] text-left overflow-x-auto">
              {initialError}
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
            className="rounded-lg text-xs font-medium px-4 gap-1.5 border-[#E5E7E9] bg-white hover:bg-[#F6F7F8] text-[#34383D]"
          >
            <RefreshCw className="h-3 w-3 text-[#777E86]" />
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
        title="Participants"
        description="Search attendees, inspect passes, and manage check-ins or event awards."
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
            size="sm"
            onClick={handleExportCsv}
            className="rounded-xl bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-2 h-10 px-4 shadow-none"
          >
            <Download className="h-4 w-4 text-[#FFFDF7]" />
            <span>Export Filtered CSV</span>
          </Button>
        }
      />

      {actionError && (
        <div className="rounded-xl border border-[#F04438]/30 bg-[#FEE2E2]/50 p-3 text-xs text-[#991B1B] flex items-center justify-between">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-bold underline ml-2 text-[#B91C1C] hover:text-[#7F1D1D]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiMetricCard
          label="Total Registrations"
          value={totalAttendees}
          icon={Users}
          tone="lavender"
          corner="sunburst"
        />
        <KpiMetricCard
          label="Verified / Checked-In"
          value={checkedInTotal}
          icon={CheckCircle2}
          tone="mint"
          corner="mint"
        />
        <KpiMetricCard
          label="Pending Check-In"
          value={pendingTotal}
          icon={Ticket}
          tone="coral"
          corner="coral"
        />
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Participant status filter">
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

          <span className="hidden sm:block h-6 w-px bg-[#DDD6C5] mx-0.5" aria-hidden="true" />

          <div className="w-full sm:w-56">
            <CustomSelect
              options={eventOptions}
              value={selectedEventId}
              onChange={setSelectedEventId}
              className="text-xs"
            />
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475]" />
          <input
            type="text"
            placeholder="Search by name, ID, email, team..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8]"
          />
        </div>
      </div>

      {/* Participants Table / Mobile Cards */}
      <div className="overflow-hidden rounded-[16px] border border-[#DDD6C5] bg-[#FFFDF7] shadow-none">
        {/* Mobile Card Feed (sm:hidden) — keeps IDs, status, and actions readable at 390x844 */}
        <div className="sm:hidden divide-y divide-[#E8E1D1]">
          {filteredParticipants.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FAF4E6] border border-[#DDD6C5] text-[#5C6475] mb-3">
                <Users className="h-5 w-5" />
              </div>
              <h4 className="text-sm font-bold text-[#172033]">No participants found</h4>
              <p className="mt-1 text-xs text-[#5C6475] max-w-sm">
                No participant records match the current filter or search criteria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("all");
                  setSelectedEventId("all");
                  setSearchQuery("");
                }}
                className="mt-3 text-xs font-bold text-[#172033] underline hover:no-underline"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredParticipants.map((p, idx) => {
              const isCheckedIn = p.attendanceStatus === "checked_in";
              const avatarTones = [
                "bg-[#DBEAFE] text-[#1E40AF]",
                "bg-[#EDE9FE] text-[#5B21B6]",
                "bg-[#FEE2E2] text-[#B91C1C]",
                "bg-[#DCFCE7] text-[#166534]",
                "bg-[#FEF08A] text-[#854D0E]",
              ];
              const avatarTone = avatarTones[idx % avatarTones.length];
              return (
                <div
                  key={`mob-${p.id}`}
                  onClick={() => handleSelectParticipant(p)}
                  className="p-4 space-y-3 bg-[#FFFDF7] active:bg-[#FAF4E6]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-xs ${avatarTone}`}>
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[13px] text-[#172033] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#5C6475] truncate">{p.email}</div>
                      </div>
                    </div>
                    {p.status === "cancelled" ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#B91C1C] bg-[#FEE2E2] px-2.5 py-1 rounded-full">
                        <XCircle className="h-3 w-3 shrink-0" />
                        Cancelled
                      </span>
                    ) : isCheckedIn ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#166534] bg-[#DCFCE7] px-2.5 py-1 rounded-full">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        Checked In
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#854D0E] bg-[#FEF08A] px-2.5 py-1 rounded-full">
                        <Clock className="h-3 w-3 shrink-0" />
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#FAF4E6]/70 border border-[#E8E1D1] px-3 py-2 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5C6475]">Reg ID</span>
                      <div className="inline-flex items-center gap-1 min-w-0">
                        <span className="font-mono text-[11.5px] font-bold text-[#172033] select-all break-all">
                          {p.registrationId}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyId(p.registrationId, e)}
                          className="text-[#5C6475] hover:text-[#172033] p-1 rounded-md hover:bg-[#EFE9DA] shrink-0"
                          aria-label={`Copy ${p.registrationId}`}
                        >
                          {copiedId === p.registrationId ? (
                            <Check className="h-3 w-3 text-[#22A06B]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#172033] truncate">{p.eventTitle}</span>
                      <span className="text-[#5C6475] shrink-0">{p.teamName || p.department || "General"}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSelectParticipant(p)}
                      className="h-9 w-full justify-center rounded-full border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1.5 shadow-none"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </Button>
                    {p.status !== "cancelled" && (
                      <Button
                        variant={isCheckedIn ? "outline" : "default"}
                        size="sm"
                        disabled={isUpdatingAttendance}
                        onClick={(e) => handleToggleCheckIn(p, e)}
                        className={
                          isCheckedIn
                            ? "h-9 w-full justify-center rounded-full text-xs font-bold bg-[#FFFDF7] text-[#172033] border border-[#DDD6C5] hover:bg-[#FAF4E6] shadow-none"
                            : "h-9 w-full justify-center rounded-full text-xs font-bold bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] shadow-none"
                        }
                      >
                        {isCheckedIn ? "Undo" : "Check In"}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (hidden sm:block) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E8E1D1] bg-[#FAF4E6] text-[11px] font-bold text-[#5C6475]">
              <tr>
                <th className="py-2.5 pl-3 pr-2 whitespace-nowrap">Attendee</th>
                <th className="px-2 py-2.5 whitespace-nowrap">Registration ID</th>
                <th className="px-2 py-2.5 whitespace-nowrap">Event</th>
                <th className="px-2 py-2.5 whitespace-nowrap">Department</th>
                <th className="px-2 py-2.5 whitespace-nowrap">Team</th>
                <th className="px-2 py-2.5 whitespace-nowrap">Status</th>
                <th className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1D1]">
              {filteredParticipants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12">
                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FAF4E6] border border-[#DDD6C5] text-[#5C6475] mb-3">
                        <Users className="h-5 w-5" />
                      </div>
                      <h4 className="text-sm font-bold text-[#172033]">No participants found</h4>
                      <p className="mt-1 text-xs text-[#5C6475] max-w-sm">
                        No participant records match the current filter or search criteria.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("all");
                          setSelectedEventId("all");
                          setSearchQuery("");
                        }}
                        className="mt-3 text-xs font-bold text-[#172033] underline hover:no-underline"
                      >
                        Reset Filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredParticipants.map((p, idx) => {
                  const isCheckedIn = p.attendanceStatus === "checked_in";
                  const rowAccentColors = [
                    "bg-[#1769E8]",
                    "bg-[#8B5CF6]",
                    "bg-[#F04438]",
                    "bg-[#43A66B]",
                    "bg-[#FFD600]",
                  ];
                  const avatarTones = [
                    "bg-[#DBEAFE] text-[#1E40AF]",
                    "bg-[#EDE9FE] text-[#5B21B6]",
                    "bg-[#FEE2E2] text-[#B91C1C]",
                    "bg-[#DCFCE7] text-[#166534]",
                    "bg-[#FEF08A] text-[#854D0E]",
                  ];
                  const rowBar = rowAccentColors[idx % rowAccentColors.length];
                  const avatarTone = avatarTones[idx % avatarTones.length];

                  return (
                    <tr
                      key={p.id}
                      tabIndex={0}
                      role="row"
                      onClick={() => handleSelectParticipant(p)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleSelectParticipant(p);
                        }
                      }}
                      className="group cursor-pointer transition-colors duration-150 hover:bg-[#FAF4E6]/60 focus-visible:outline-none focus-visible:bg-[#FAF4E6]/60"
                    >
                      <td className="py-2.5 pl-3 pr-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`h-8 w-[3px] rounded-full shrink-0 ${rowBar}`} aria-hidden="true" />
                          <div className={`flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-full font-bold text-[10.5px] ${avatarTone}`}>
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[12px] font-bold text-[#172033] group-hover:underline truncate max-w-[125px] xl:max-w-[180px]">
                                {p.name}
                              </span>
                              {p.awardLabel && (
                                <span className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap rounded-full bg-[#FEF08A] text-[#854D0E] border border-[#E5C200]/50 px-1.5 py-0.5 text-[9.5px] font-bold">
                                  <Trophy className="h-2.5 w-2.5 text-[#854D0E] shrink-0" />
                                  {p.awardLabel}
                                </span>
                              )}
                            </div>
                            <span className="text-[10.5px] text-[#5C6475] truncate max-w-[145px] xl:max-w-[205px]" title={p.email}>
                              {p.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-2 py-2.5 font-mono text-[10.5px] tabular-nums tracking-tight text-[#172033] whitespace-nowrap font-semibold">
                        <div className="flex items-center gap-1">
                          <span className="select-all">{p.registrationId}</span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyId(p.registrationId, e)}
                            className="text-[#5C6475] hover:text-[#172033] p-1 rounded-md hover:bg-[#EFE9DA] transition-colors shrink-0"
                            aria-label={`Copy ${p.registrationId}`}
                          >
                            {copiedId === p.registrationId ? (
                              <Check className="h-3 w-3 text-[#22A06B]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-2 py-2.5 text-[11.5px] font-bold text-[#172033] max-w-[130px] xl:max-w-[190px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`h-4 w-[3px] rounded-full shrink-0 ${p.status === "cancelled" ? "bg-[#F04438]" : "bg-[#1769E8]"}`} aria-hidden="true" />
                          <span className="truncate" title={p.eventTitle}>{p.eventTitle}</span>
                        </div>
                      </td>

                      <td className="px-2 py-2.5 text-[11.5px] font-medium text-[#5C6475] max-w-[90px] xl:max-w-[125px] truncate" title={p.department || "General"}>
                        {p.department || "General"}
                      </td>

                      <td className="px-2 py-2.5 whitespace-nowrap">
                        {p.teamName ? (
                          <span
                            title={p.teamName}
                            className="inline-flex items-center rounded-full bg-[#FFFDF7] border border-[#DDD6C5] px-2 py-0.5 text-[10.5px] font-bold text-[#172033] max-w-[96px] xl:max-w-[125px] truncate whitespace-nowrap"
                          >
                            {p.teamName}
                          </span>
                        ) : (
                          <span className="text-[#7A8394] text-xs font-medium">—</span>
                        )}
                      </td>

                      <td className="px-2 py-2.5 whitespace-nowrap">
                        {p.status === "cancelled" ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#B91C1C] bg-[#FEE2E2] px-2 py-0.5 rounded-full">
                            <XCircle className="h-3 w-3 text-[#B91C1C] shrink-0" />
                            Cancelled
                          </span>
                        ) : isCheckedIn ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#166534] bg-[#DCFCE7] px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="h-3 w-3 text-[#166534] shrink-0" />
                            Checked In
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[10.5px] font-bold text-[#854D0E] bg-[#FEF08A] px-2 py-0.5 rounded-full">
                            <Clock className="h-3 w-3 text-[#854D0E] shrink-0" />
                            Pending
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSelectParticipant(p)}
                            className="h-7 w-7 p-0 rounded-full text-[#5C6475] hover:text-[#172033] hover:bg-[#EFE9DA] shrink-0"
                            aria-label="Inspect pass"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {p.status !== "cancelled" && (
                            <Button
                              variant={isCheckedIn ? "outline" : "default"}
                              size="sm"
                              disabled={isUpdatingAttendance}
                              onClick={(e) => handleToggleCheckIn(p, e)}
                              className={
                                isCheckedIn
                                  ? "h-7 rounded-full text-[11px] px-3 font-bold bg-[#FFFDF7] text-[#172033] border border-[#DDD6C5] hover:bg-[#FAF4E6] shadow-none whitespace-nowrap shrink-0"
                                  : "h-7 rounded-full text-[11px] px-3 font-bold bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] shadow-none whitespace-nowrap shrink-0"
                              }
                            >
                              {isCheckedIn ? "Undo" : "Check In"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Participant Pass Inspector SlideOver */}
      <SlideOver
        isOpen={Boolean(selectedParticipant)}
        onClose={() => setSelectedParticipant(null)}
        title="Attendee Digital Credential"
        subtitle={selectedParticipant?.registrationId}
        widthClass="max-w-md"
      >
        {selectedParticipant && (
          <div className="space-y-6">
            {/* Visual Pass Card */}
            <div className="rounded-xl border border-[#E5E7E9] bg-[#F6F7F8] text-[#34383D] p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#E5E7E9] pb-3">
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#858B93]">
                  SKETCH OFFICIAL PASS
                </span>
                <Badge
                  variant="secondary"
                  className={
                    selectedParticipant.attendanceStatus === "checked_in"
                      ? "bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] font-semibold text-[10px]"
                      : "bg-white text-[#858B93] border border-[#E5E7E9] text-[10px]"
                  }
                >
                  {selectedParticipant.attendanceStatus === "checked_in" ? "CHECKED IN" : "VALID ENTRY"}
                </Badge>
              </div>

              {/* Real Scannable QR Pass */}
              <div className="flex flex-col items-center justify-center p-3 rounded-lg bg-white border border-[#E5E7E9] text-[#34383D]">
                <ParticipantQrCode
                  value={selectedParticipant.qrCredentialId || selectedParticipant.registrationId}
                  size={136}
                />
                <span className="mt-2 font-mono text-xs font-bold text-[#34383D]">
                  {selectedParticipant.registrationId}
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-[#34383D]">{selectedParticipant.name}</h3>
                <p className="text-xs text-[#858B93]">{selectedParticipant.eventTitle}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs border-t border-[#E5E7E9] pt-3">
                <div>
                  <span className="text-[#858B93] text-[10px] uppercase font-mono block">Department</span>
                  <span className="text-[#34383D] font-medium">{selectedParticipant.department || "General"}</span>
                </div>
                <div>
                  <span className="text-[#858B93] text-[10px] uppercase font-mono block">Team</span>
                  <span className="text-[#34383D] font-medium">{selectedParticipant.teamName || "Individual"}</span>
                </div>
              </div>
            </div>

            {/* Profile & Contact Details */}
            <div className="rounded-xl border border-[#E5E7E9] bg-white p-4 space-y-3 text-xs shadow-xs">
              <div className="flex items-center justify-between py-1 border-b border-[#E5E7E9]">
                <span className="text-[#858B93] flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#777E86]" /> Email Address
                </span>
                <span className="font-semibold text-[#34383D]">{selectedParticipant.email}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E5E7E9]">
                <span className="text-[#858B93] flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#777E86]" /> Phone Number
                </span>
                <span className="font-medium text-[#34383D]">{selectedParticipant.phone || "Not provided"}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E5E7E9]">
                <span className="text-[#858B93] flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#777E86]" /> Registered Date
                </span>
                <span className="font-medium text-[#34383D]">{formatDate(selectedParticipant.registeredAt)}</span>
              </div>
              {selectedParticipant.checkedInAt && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#858B93] flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#777E86]" /> Verified At
                  </span>
                  <span className="font-medium text-[#34383D]">{formatDate(selectedParticipant.checkedInAt)}</span>
                </div>
              )}
            </div>

            {/* Custom Registration Form Responses */}
            {selectedParticipant.customAnswers && Object.keys(selectedParticipant.customAnswers).length > 0 && (
              <div className="rounded-xl border border-[#E5E7E9] bg-white p-4 space-y-3 text-xs shadow-xs">
                <div className="flex items-center justify-between border-b border-[#E5E7E9] pb-2">
                  <span className="font-semibold text-[#34383D] flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[#777E86]" />
                    Custom Registration Responses
                  </span>
                  <Badge variant="outline" className="text-[10px] font-mono bg-[#F6F7F8] border-[#E5E7E9] text-[#858B93]">
                    {Object.keys(selectedParticipant.customAnswers).length} fields
                  </Badge>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1 divide-y divide-[#E5E7E9]">
                  {Object.entries(selectedParticipant.customAnswers).map(([key, value]) => {
                    let displayVal = "—";
                    if (value !== undefined && value !== null && value !== "") {
                      if (Array.isArray(value)) displayVal = value.join(", ");
                      else if (typeof value === "boolean") displayVal = value ? "Yes" : "No";
                      else displayVal = String(value);
                    }
                    const matchedEvent = initialEvents.find((ev) => ev.id === selectedParticipant.eventId);
                    const schemaFieldLabel = matchedEvent?.registrationForm?.sections
                      ?.flatMap((sec) => sec.fields || [])
                      ?.find((f) => f.id === key)?.label;
                    const formattedKey =
                      schemaFieldLabel ||
                      key
                        .replace(/^f_[a-z]+_/i, "")
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c) => c.toUpperCase());

                    return (
                      <div
                        key={key}
                        className="flex flex-col pt-1.5 first:pt-0 gap-0.5"
                      >
                        <span className="text-[11px] font-mono text-[#858B93]">
                          {formattedKey}
                        </span>
                        <span className="text-xs font-semibold text-[#34383D] break-words">
                          {displayVal}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Event Award / Winner Designation */}
            {selectedParticipant.status !== "cancelled" && (
              <div className="rounded-xl border border-[#E5D7A0] bg-[#FFFBE6] p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#172033] flex items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 text-[#CA8A04]" />
                      Event Winner / Award
                    </span>
                    <span className="text-[11px] text-[#5C6475] block mt-0.5">
                      For: <strong className="text-[#172033]">{selectedParticipant.eventTitle}</strong>
                    </span>
                  </div>
                  {selectedParticipant.awardLabel && (
                    <span className="rounded-full bg-[#FFD600] text-[#172033] border border-[#E5C200] px-2 py-0.5 text-[10px] font-bold shrink-0">
                      {selectedParticipant.awardLabel}
                    </span>
                  )}
                </div>

                {selectedParticipant.attendanceStatus !== "checked_in" ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#5C6475] leading-relaxed">
                      Check in this attendee first before assigning a winner award.
                    </p>
                    {selectedParticipant.awardTier && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isSavingAward}
                        onClick={async () => {
                          setAwardTierDraft("");
                          setAwardLabelDraft("");
                          setIsSavingAward(true);
                          try {
                            const res = await assignParticipantAwardAction({
                              participantId: selectedParticipant.id,
                              eventId: selectedParticipant.eventId,
                              awardTier: null,
                              awardLabel: null,
                            });
                            if (res.success) {
                              setParticipants((prev) =>
                                prev.map((p) =>
                                  p.id === selectedParticipant.id
                                    ? { ...p, awardTier: null, awardLabel: null }
                                    : p
                                )
                              );
                              setSelectedParticipant((prev) =>
                                prev ? { ...prev, awardTier: null, awardLabel: null } : null
                              );
                              setAwardNotice("Award cleared.");
                            }
                          } finally {
                            setIsSavingAward(false);
                          }
                        }}
                        className="w-full h-8 rounded-lg text-xs font-semibold border-[#E5C200] text-[#854D0E] hover:bg-[#FEF08A]/60"
                      >
                        Clear Existing Award
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <CustomSelect
                      options={[
                        { value: "", label: "No Award (Standard Participant)" },
                        { value: "winner_1st", label: "1st Place Winner" },
                        { value: "winner_2nd", label: "2nd Place — First Runner-Up" },
                        { value: "winner_3rd", label: "3rd Place — Second Runner-Up" },
                        { value: "special_mention", label: "Special Mention Award" },
                        { value: "custom", label: "Custom Award Title" },
                      ]}
                      value={awardTierDraft}
                      onChange={setAwardTierDraft}
                      searchable={false}
                    />
                    {awardTierDraft && (
                      <input
                        type="text"
                        value={awardLabelDraft}
                        onChange={(e) => setAwardLabelDraft(e.target.value)}
                        placeholder="Optional custom title (e.g. 1st Place — Best UI/UX)"
                        className="w-full h-9 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] px-3 text-xs text-[#172033] placeholder:text-[#7A8394] focus:outline-none focus:border-[#1769E8]"
                      />
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSavingAward}
                      onClick={handleSaveParticipantAward}
                      className="w-full h-8 rounded-xl bg-[#172033] text-[#FFFDF7] text-xs font-bold hover:bg-[#24304A]"
                    >
                      {isSavingAward ? "Saving Award..." : "Save Award"}
                    </Button>
                    {awardNotice && (
                      <p className="text-[11px] font-semibold text-[#166534]">
                        {awardNotice}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Actions: Attendance Toggle & Registration Cancellation */}
            <div className="flex flex-col gap-2 pt-2">
              {selectedParticipant.status !== "cancelled" ? (
                <>
                  <div className="flex items-center gap-2">
                    <Button
                      variant={selectedParticipant.attendanceStatus === "checked_in" ? "outline" : "charcoal"}
                      className="flex-1 rounded-lg text-xs font-semibold h-10 bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] hover:bg-[#D9DCE0]"
                      disabled={isUpdatingAttendance || isCancellingReg}
                      onClick={() => handleToggleCheckIn(selectedParticipant)}
                    >
                      {selectedParticipant.attendanceStatus === "checked_in" ? (
                        <>
                          <Undo2 className="h-3.5 w-3.5 mr-1.5" />
                          Undo Check-in
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                          Verify &amp; Check In
                        </>
                      )}
                    </Button>
                  </div>

                  {confirmCancelId === selectedParticipant.id ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 space-y-2 text-xs">
                      <p className="font-semibold text-rose-900">
                        Cancel this registration? This will revoke the ticket and free capacity.
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={isCancellingReg}
                          onClick={() => handleCancelRegistration(selectedParticipant)}
                          className="flex-1 rounded-md text-xs font-semibold h-8 bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          {isCancellingReg ? "Cancelling..." : "Confirm Cancellation"}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isCancellingReg}
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-md text-xs h-8 px-3 border-zinc-300"
                        >
                          Keep
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmCancelId(selectedParticipant.id)}
                      className="w-full rounded-lg text-xs font-medium h-9 border-[#E5E7E9] text-rose-700 hover:bg-rose-50 hover:border-rose-200 gap-1.5"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      <span>Cancel Registration</span>
                    </Button>
                  )}
                </>
              ) : (
                <div className="rounded-lg border border-zinc-200 bg-zinc-100 p-3 text-center text-xs text-zinc-600 font-medium">
                  This registration has been cancelled.
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
