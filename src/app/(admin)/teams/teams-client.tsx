"use client";

import { useState } from "react";
import {
  Search,
  User,
  Mail,
  CheckCircle2,
  ArrowRight,
  Download,
  AlertTriangle,
  RefreshCw,
  Users,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { SlideOver } from "@/components/ui/slide-over";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { EmptyState } from "@/components/feedback/feedback-states";
import {
  MemphisHeroBanner,
  MemphisCornerAccent,
  MemphisCornerVariant,
  MemphisFilterPill,
} from "@/components/theme/memphis-ui";
import { Team, EventItem, AwardTier } from "@/types";
import { assignTeamAwardAction } from "@/app/actions/winner-actions";

interface TeamsClientProps {
  initialTeams: Team[];
  initialEvents: EventItem[];
  isPreview: boolean;
  initialError?: string | null;
}

export default function TeamsClient({
  initialTeams,
  initialEvents,
  isPreview,
  initialError,
}: TeamsClientProps) {
  const [teams, setTeams] = useState<Team[]>(initialTeams);
  const [activeTab, setActiveTab] = useState("all");
  const [selectedEventId, setSelectedEventId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [teamAwardTierDraft, setTeamAwardTierDraft] = useState<string>("");
  const [teamAwardLabelDraft, setTeamAwardLabelDraft] = useState<string>("");
  const [isSavingTeamAward, setIsSavingTeamAward] = useState(false);
  const [teamAwardNotice, setTeamAwardNotice] = useState<string | null>(null);

  const handleSaveTeamAward = async () => {
    if (!selectedTeam || isSavingTeamAward) return;
    setIsSavingTeamAward(true);
    setTeamAwardNotice(null);
    try {
      const tier = teamAwardTierDraft ? (teamAwardTierDraft as AwardTier) : null;
      const res = await assignTeamAwardAction({
        teamId: selectedTeam.id,
        eventId: selectedTeam.eventId,
        awardTier: tier,
        awardLabel: tier ? teamAwardLabelDraft.trim() || null : null,
      });
      if (!res.success) {
        setTeamAwardNotice(res.message);
        return;
      }
      setTeams((prev) =>
        prev.map((t) =>
          t.id === selectedTeam.id
            ? { ...t, awardTier: res.data.awardTier, awardLabel: res.data.awardLabel }
            : t
        )
      );
      setSelectedTeam((prev) =>
        prev ? { ...prev, awardTier: res.data.awardTier, awardLabel: res.data.awardLabel } : null
      );
      setTeamAwardLabelDraft(res.data.awardLabel || "");
      setTeamAwardNotice(res.message || "Team award saved.");
    } finally {
      setIsSavingTeamAward(false);
    }
  };

  const filteredTeams = teams.filter((t) => {
    const matchesEvent = selectedEventId === "all" || t.eventId === selectedEventId;
    const isComplete = t.memberCount === t.maxMembers;
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "complete" && isComplete) ||
      (activeTab === "open" && !isComplete);
    const matchesSearch =
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.captainName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.eventTitle.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesEvent && matchesTab && matchesSearch;
  });

  // Client-side CSV export
  const handleExportTeamsCsv = () => {
    const headers = [
      "Team ID",
      "Team Name",
      "Event Title",
      "Captain Name",
      "Captain Email",
      "Current Members",
      "Max Capacity",
      "Status",
    ];

    const escapeCsv = (val: unknown) => {
      let str = String(val ?? "");
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return `"${str}"`;
    };

    const rows = filteredTeams.map((t) => [
      escapeCsv(t.id),
      escapeCsv(t.name),
      escapeCsv(t.eventTitle),
      escapeCsv(t.captainName),
      escapeCsv(t.captainEmail),
      escapeCsv(t.memberCount),
      escapeCsv(t.maxMembers),
      escapeCsv(t.status),
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sketch_teams_roster_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const eventOptions = [
    { value: "all", label: "All Team Events" },
    ...initialEvents.filter((e) => e.hasTeams).map((e) => ({ value: e.id, label: e.title })),
  ];

  const filterTabs = [
    { id: "all", label: "All Teams", count: filteredTeams.length },
    { id: "complete", label: "Full Roster" },
    { id: "open", label: "Open Slots" },
  ];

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
              Failed to load team rosters from PostgreSQL:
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
        title="Teams"
        description="Manage team rosters, captain contacts, and team awards."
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
            onClick={handleExportTeamsCsv}
            className="rounded-xl bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-2 h-10 px-4 shadow-none"
          >
            <Download className="h-4 w-4 text-[#FFFDF7]" />
            <span>Export Teams CSV</span>
          </Button>
        }
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Team capacity filter">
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
            placeholder="Search by team, captain, or event..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8]"
          />
        </div>
      </div>

      {/* Teams Grid */}
      {filteredTeams.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teams found"
          description={
            searchQuery || selectedEventId !== "all" || activeTab !== "all"
              ? "No team rosters match your current filter or search criteria."
              : "No team records have been created or registered yet."
          }
          actionLabel={searchQuery || selectedEventId !== "all" || activeTab !== "all" ? "Reset Filters" : undefined}
          onAction={() => {
            setSearchQuery("");
            setSelectedEventId("all");
            setActiveTab("all");
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTeams.map((team, cardIdx) => {
            const isFull = team.memberCount === team.maxMembers;
            const members = team.members || [];
            const cornerCycle: MemphisCornerVariant[] = ["yellow", "coral", "blue", "stripes"];
            const barPalette = ["bg-[#1769E8]", "bg-[#FFD600]", "bg-[#1769E8]", "bg-[#FFD600]", "bg-[#1769E8]", "bg-[#F04438]"];
            const barColor = isFull
              ? "bg-[#1769E8]"
              : team.memberCount >= 2
              ? "bg-[#FFD600]"
              : barPalette[cardIdx % barPalette.length];

            return (
              <div
                key={team.id}
                tabIndex={0}
                role="button"
                aria-label={`View details for team ${team.name}`}
                onClick={() => {
                  setSelectedTeam(team);
                  setTeamAwardTierDraft(team.awardTier || "");
                  setTeamAwardLabelDraft(team.awardLabel || "");
                  setTeamAwardNotice(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedTeam(team);
                    setTeamAwardTierDraft(team.awardTier || "");
                    setTeamAwardLabelDraft(team.awardLabel || "");
                    setTeamAwardNotice(null);
                  }
                }}
                className="relative overflow-hidden group cursor-pointer flex flex-col justify-between rounded-[16px] border border-[#DDD6C5] bg-[#FFFDF7] p-5 shadow-none transition-colors duration-150 hover:border-[#C9C0AC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30 select-none"
              >
                <MemphisCornerAccent
                  variant={cornerCycle[cardIdx % cornerCycle.length]}
                />
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-2 pr-7">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[17px] font-extrabold text-[#172033] tracking-tight group-hover:underline truncate">
                          {team.name}
                        </h3>
                        {team.awardLabel && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF08A] text-[#854D0E] border border-[#E5C200]/50 px-2 py-0.5 text-[10px] font-bold">
                            <Trophy className="h-2.5 w-2.5 text-[#854D0E]" />
                            {team.awardLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-[#5C6475] block truncate mt-0.5">
                        {team.eventTitle}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shrink-0 whitespace-nowrap ${
                        isFull
                          ? "bg-[#BBF7D0] text-[#166534]"
                          : team.memberCount >= 2
                          ? "bg-[#FEF08A] text-[#854D0E]"
                          : "bg-[#EDE9FE] text-[#5B21B6]"
                      }`}
                    >
                      {isFull ? "Full Roster" : `${team.memberCount}/${team.maxMembers} Slots`}
                    </span>
                  </div>

                  {/* Roster Capacity Progress Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-xs font-medium text-[#5C6475] mb-1.5">
                      <span>Roster Capacity</span>
                      <span className="font-bold text-[#172033] tabular-nums">
                        {team.memberCount} of {team.maxMembers}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#EFE9DA] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${Math.min(100, (team.memberCount / Math.max(1, team.maxMembers)) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-[#E8E1D1] pt-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5C6475] font-medium flex items-center gap-1.5 shrink-0">
                        <User className="h-3.5 w-3.5" /> Captain
                      </span>
                      <span className="font-bold text-[#172033] truncate">{team.captainName}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5C6475] font-medium flex items-center gap-1.5 shrink-0">
                        <Mail className="h-3.5 w-3.5" /> Email
                      </span>
                      <span className="text-[#172033] font-medium truncate max-w-[190px]">{team.captainEmail}</span>
                    </div>
                  </div>

                  {/* Member Avatars preview & Inspect Roster Pill */}
                  <div className="mt-4 pt-3.5 border-t border-[#E8E1D1] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-hidden">
                      {members.slice(0, 4).map((m, idx) => {
                        const tones = [
                          "bg-[#DBEAFE] text-[#1E40AF]",
                          "bg-[#EDE9FE] text-[#5B21B6]",
                          "bg-[#FEE2E2] text-[#B91C1C]",
                          "bg-[#FEF08A] text-[#854D0E]",
                        ];
                        return (
                          <div
                            key={`${m.email}-${idx}`}
                            title={m.name}
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${tones[idx % tones.length]}`}
                          >
                            {m.name.charAt(0).toUpperCase()}
                          </div>
                        );
                      })}
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 py-1.5 text-xs font-bold text-[#172033] group-hover:bg-[#172033] group-hover:text-[#FFFDF7] group-hover:border-[#172033] transition-colors shrink-0 whitespace-nowrap">
                      Inspect Roster
                      <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Team Roster SlideOver Drawer */}
      <SlideOver
        isOpen={Boolean(selectedTeam)}
        onClose={() => setSelectedTeam(null)}
        title={selectedTeam?.name || "Team Roster"}
        subtitle={selectedTeam?.eventTitle}
        widthClass="max-w-lg"
      >
        {selectedTeam && (
          <div className="space-y-6">
            {/* Captain Hero Box */}
            <div className="rounded-xl border border-[#E5E7E9]  bg-[#F9FAFB]  p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10 border border-[#E5E7E9]  bg-[#25292F] text-white">
                  <AvatarFallback className="bg-[#25292F] dark:bg-[#30353A] text-white  font-bold text-xs">
                    {selectedTeam.captainName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-[#34383D] ">
                      {selectedTeam.captainName}
                    </span>
                    <Badge variant="default" className="text-[9px] py-0 px-1.5">
                      Captain
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#858B93] ">{selectedTeam.captainEmail}</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#858B93]  block uppercase">Status</span>
                <span className="text-xs font-bold text-[#34383D]  capitalize">{selectedTeam.status}</span>
              </div>
            </div>

            {/* Team Award / Winner Designation (Applies to All Members) */}
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/25 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#17191C] dark:text-[#F3F4F6] flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  Team Award (All Roster Members)
                </span>
                {selectedTeam.awardLabel && (
                  <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold">
                    {selectedTeam.awardLabel}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <select
                  value={teamAwardTierDraft}
                  onChange={(e) => setTeamAwardTierDraft(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#D0D5DD] dark:border-[#343A42] bg-white dark:bg-[#121417] px-3 text-xs text-[#17191C] dark:text-[#F3F4F6] focus:outline-none focus:border-[#17191C]"
                >
                  <option value="">No Award</option>
                  <option value="winner_1st">1st Place Winner</option>
                  <option value="winner_2nd">2nd Place — First Runner-Up</option>
                  <option value="winner_3rd">3rd Place — Second Runner-Up</option>
                  <option value="special_mention">Special Mention Award</option>
                  <option value="custom">Custom Award Title</option>
                </select>
                {teamAwardTierDraft && (
                  <input
                    type="text"
                    value={teamAwardLabelDraft}
                    onChange={(e) => setTeamAwardLabelDraft(e.target.value)}
                    placeholder="Optional custom label (e.g. 1st Place — Best Hack)"
                    className="w-full h-9 rounded-lg border border-[#D0D5DD] dark:border-[#343A42] bg-white dark:bg-[#121417] px-3 text-xs text-[#17191C] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#17191C]"
                  />
                )}
                <Button
                  type="button"
                  size="sm"
                  disabled={isSavingTeamAward}
                  onClick={handleSaveTeamAward}
                  className="w-full h-8 rounded-lg bg-[#17191C] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold hover:opacity-90"
                >
                  {isSavingTeamAward ? "Saving Team Award..." : "Save Team Award"}
                </Button>
                {teamAwardNotice && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    {teamAwardNotice}
                  </p>
                )}
              </div>
            </div>

            {/* Roster Members List */}
            <div>
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E7E9] ">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#858B93] ">
                  Registered Team Members ({selectedTeam.members?.length || 0})
                </h3>
                <span className="text-[11px] text-[#858B93] ">
                  Max Capacity: {selectedTeam.maxMembers}
                </span>
              </div>

              <div className="mt-3 divide-y divide-[#F0F1F2] dark:divide-[#262A2E]">
                {(selectedTeam.members || []).map((member, idx) => (
                  <div
                    key={`${member.email}-${idx}`}
                    className="py-3 flex items-center justify-between hover:bg-[#F9FAFB] dark:hover:bg-[#151719] px-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EAECEF]  text-[#34383D]  font-bold text-[10px]">
                        {member.name.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#34383D] ">{member.name}</span>
                          {(member as any).attendanceStatus === "checked_in" && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#34383D] " />
                          )}
                        </div>
                        <div className="text-[11px] text-[#858B93]  flex items-center gap-1 font-mono">
                          <span>{(member as any).registrationId || member.email}</span>
                          {member.department && (
                            <>
                              <span>•</span>
                              <span>{member.department}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          (member as any).attendanceStatus === "checked_in"
                            ? "bg-[#EAECEF] dark:bg-[#E8EAED] text-[#34383D] dark:text-[#111315]"
                            : "bg-[#F6F7F8]  text-[#858B93] "
                        }`}
                      >
                        {(member as any).attendanceStatus === "checked_in" ? "Checked In" : "Pending"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
