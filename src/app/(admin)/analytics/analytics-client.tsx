"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Users,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  ArrowRight,
  CalendarCheck,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import { MemphisHeroBanner, KpiMetricCard } from "@/components/theme/memphis-ui";
import { MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { EventItem, Participant, CertificateRecord } from "@/types";
import {
  getStoredEvents,
  getAllParticipants,
  getStoredCertificates,
} from "@/lib/registration-store";

interface AnalyticsClientProps {
  initialEvents: EventItem[];
  initialParticipants: Participant[];
  initialCertificates?: CertificateRecord[];
  isPreview: boolean;
}

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const PREVIEW_REGISTRATION_COUNTS = [8, 2, 17, 2, 7, 5, 2];
const PREVIEW_CHECKIN_COUNTS = [5, 1, 14, 2, 5, 4, 1];

const PREVIEW_ACTIVE_EVENTS = [
  {
    id: "evt-01",
    name: "Design Sprint '26",
    progress: 74,
    checkedIn: 642,
    totalRegistered: 868,
    activeRound: "Competition Stages",
    teamsAdvanced: "Team Format",
  },
  {
    id: "evt-02",
    name: "Prompt to Prototype",
    progress: 48,
    checkedIn: 240,
    totalRegistered: 500,
    activeRound: "Competition Stages",
    teamsAdvanced: "Team Format",
  },
];

function computeYAxisScale(maxValue: number): { yMax: number; ticks: number[] } {
  if (maxValue <= 20) {
    return { yMax: 20, ticks: [20, 16, 12, 8, 4, 0] };
  }
  const rawStep = maxValue / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceNormalized = 1;
  if (normalized <= 1) niceNormalized = 1;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 4) niceNormalized = 4;
  else if (normalized <= 5) niceNormalized = 5;
  else niceNormalized = 10;

  const step = niceNormalized * magnitude;
  const yMax = step * 5;
  return {
    yMax,
    ticks: [yMax, step * 4, step * 3, step * 2, step, 0],
  };
}

export default function AnalyticsClient({
  initialEvents,
  initialParticipants,
  initialCertificates = [],
  isPreview,
}: AnalyticsClientProps) {
  const [events, setEvents] = useState<EventItem[]>(
    initialEvents.length > 0 ? initialEvents : isPreview ? MOCK_EVENTS : []
  );
  const [participants, setParticipants] = useState<Participant[]>(
    initialParticipants.length > 0
      ? initialParticipants
      : isPreview
        ? MOCK_PARTICIPANTS
        : []
  );
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    initialCertificates
  );
  const [selectedEventId, setSelectedEventId] = useState("all");

  // Registration Trends Bar Chart local state
  const [trendMode, setTrendMode] = useState<"registrations" | "checkins">(
    "registrations"
  );
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  // Live Event Throughput local state
  const [throughputIdx, setThroughputIdx] = useState(0);

  useEffect(() => {
    if (isPreview) {
      const syncData = () => {
        setEvents(getStoredEvents());
        setParticipants(getAllParticipants());
        setCertificates(getStoredCertificates());
      };
      syncData();
      window.addEventListener("sketch_store_updated", syncData);
      return () => window.removeEventListener("sketch_store_updated", syncData);
    }
  }, [isPreview]);

  const eventOptions = [
    { value: "all", label: "All Events Combined" },
    ...events.map((e) => ({ value: e.id, label: e.title })),
  ];

  // Dynamic calculations based on live data (excluding cancelled registrations)
  const filteredAttendees = useMemo(
    () =>
      (selectedEventId === "all"
        ? participants
        : participants.filter((p) => p.eventId === selectedEventId)
      ).filter((p) => p.status !== "cancelled"),
    [participants, selectedEventId]
  );

  const totalRegistered = filteredAttendees.length;
  const totalCheckedIn = filteredAttendees.filter(
    (p) => p.attendanceStatus === "checked_in"
  ).length;
  const overallTurnout =
    totalRegistered > 0
      ? `${Math.round((totalCheckedIn / totalRegistered) * 100)}%`
      : "0%";

  // Normalize equivalent department names
  const normalizeDept = (raw?: string) => {
    const clean = (raw || "").trim();
    if (!clean) return "General / Other";
    const lower = clean.toLowerCase();
    if (
      lower === "cse" ||
      lower === "computer science" ||
      lower === "cse core" ||
      lower.startsWith("computer science & engineering")
    ) {
      return "Computer Science & Engineering (CSE)";
    }
    if (
      lower === "ece" ||
      lower.startsWith("electronics & communication")
    ) {
      return "Electronics & Communication Engineering (ECE)";
    }
    if (lower === "it" || lower.startsWith("information technology")) {
      return "Information Technology (IT)";
    }
    return clean;
  };

  // Department distribution
  const deptCounts = useMemo(() => {
    const map: Record<string, number> = {};
    filteredAttendees.forEach((p) => {
      const dept = normalizeDept(p.department);
      map[dept] = (map[dept] || 0) + 1;
    });
    return map;
  }, [filteredAttendees]);

  const filteredCerts =
    selectedEventId === "all"
      ? certificates
      : certificates.filter((c) => c.eventId === selectedEventId);
  const totalCertificatesIssued = filteredCerts.length;

  // 7-day Registration & Check-in Trends
  const { regCounts, checkinCounts } = useMemo(() => {
    if (isPreview && filteredAttendees.length === 0) {
      return {
        regCounts: PREVIEW_REGISTRATION_COUNTS,
        checkinCounts: PREVIEW_CHECKIN_COUNTS,
      };
    }

    const rCounts = new Array(7).fill(0);
    const cCounts = new Array(7).fill(0);

    filteredAttendees.forEach((p) => {
      if (p.registeredAt) {
        const d = new Date(p.registeredAt);
        if (!isNaN(d.getTime())) {
          rCounts[d.getDay()] += 1;
        }
      }
      if (p.checkedInAt && p.attendanceStatus === "checked_in") {
        const d = new Date(p.checkedInAt);
        if (!isNaN(d.getTime())) {
          cCounts[d.getDay()] += 1;
        }
      }
    });

    return { regCounts: rCounts, checkinCounts: cCounts };
  }, [filteredAttendees, isPreview]);

  const activeCounts =
    trendMode === "registrations" ? regCounts : checkinCounts;
  const totalInSeries = activeCounts.reduce((acc, c) => acc + c, 0);
  const maxInSeries = Math.max(...activeCounts, 0);
  const { yMax, ticks: yTicks } = useMemo(
    () => computeYAxisScale(maxInSeries),
    [maxInSeries]
  );

  // Live Event Throughput data
  const throughputEvents = useMemo(() => {
    const mapped = events
      .filter(
        (e) =>
          e.lifecycle === "published" ||
          e.lifecycle === "live" ||
          e.lifecycle === "draft"
      )
      .map((e) => {
        const eventParticipants = participants.filter(
          (p) => p.eventId === e.id && p.status !== "cancelled"
        );
        const total =
          eventParticipants.length > 0
            ? eventParticipants.length
            : e.registeredCount || 0;
        const checked =
          eventParticipants.length > 0
            ? eventParticipants.filter(
                (p) => p.attendanceStatus === "checked_in"
              ).length
            : e.checkedInCount || 0;
        const progress = total > 0 ? Math.round((checked / total) * 100) : 0;
        return {
          id: e.id,
          name: e.title,
          progress,
          checkedIn: checked,
          totalRegistered: total,
          activeRound: e.hasRounds
            ? "Competition Stages"
            : "Single Stage Session",
          teamsAdvanced: e.hasTeams ? "Team Format" : "Individual",
        };
      });

    if (mapped.length > 0) return mapped;
    return isPreview ? PREVIEW_ACTIVE_EVENTS : [];
  }, [events, participants, isPreview]);

  const safeThroughputIdx = Math.min(
    throughputIdx,
    Math.max(0, throughputEvents.length - 1)
  );
  const currentThroughput = throughputEvents[safeThroughputIdx];
  const gaugeTotalLength = 235.6;
  const gaugeOffset = currentThroughput
    ? gaugeTotalLength - (gaugeTotalLength * currentThroughput.progress) / 100
    : gaugeTotalLength;

  const deptBarColors = ["bg-[#F04438]", "bg-[#FFD600]", "bg-[#1769E8]"];

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1440px] mx-auto text-[#172033]">
      {/* Full-Bleed Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        title="Analytics"
        description="Registration trends, check-in rates, and department breakdown."
        badge={
          isPreview ? (
            <Badge
              variant="outline"
              className="text-[10px] uppercase font-bold bg-[#FFFDF7] border-[#172033]/20 text-[#172033]"
            >
              Preview
            </Badge>
          ) : undefined
        }
        action={
          <div className="w-full sm:w-64">
            <label className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#172033] mb-1">
              ANALYTICS SCOPE
            </label>
            <div className="rounded-xl bg-[#FFFDF7] shadow-none">
              <CustomSelect
                options={eventOptions}
                value={selectedEventId}
                onChange={setSelectedEventId}
              />
            </div>
          </div>
        }
      />

      {/* 4 Flat KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiMetricCard
          label="Turnout Rate"
          value={overallTurnout}
          subtitle="Verified at terminal"
          icon={Users}
          tone="lavender"
          corner="sunburst"
        />
        <KpiMetricCard
          label="Registrations"
          value={totalRegistered}
          subtitle="In current scope"
          icon={Calendar}
          tone="coral"
          corner="cobalt"
        />
        <KpiMetricCard
          label="Checked In"
          value={totalCheckedIn}
          subtitle="Passes validated"
          icon={CheckCircle2}
          tone="mint"
        />
        <KpiMetricCard
          label="Certificates"
          value={totalCertificatesIssued}
          subtitle="100% delivery rate"
          icon={Award}
          tone="sunburst"
          corner="coral"
        />
      </div>

      {/* Main Charts Row: Registration Trends (7) + Live Event Throughput (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Registration Trends Bar Chart */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none">
          {/* Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5">
              <BarChart3 className="h-5 w-5 text-[#172033] mt-0.5 shrink-0 stroke-[2]" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[17px] font-black tracking-tight text-[#172033]">
                    Registration Trends
                  </h3>
                  <span className="rounded-full bg-[#FEF08A]/75 border border-[#EFE2A0] px-2.5 py-0.5 text-[10.5px] font-bold text-[#6E4909]">
                    {isPreview ? "Preview Data" : "Live Trajectory"}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#5C6475]">
                  {totalInSeries.toLocaleString()} total{" "}
                  {trendMode === "registrations"
                    ? "registrations"
                    : "check-ins"}{" "}
                  across 7 days
                </p>
              </div>
            </div>

            {/* Toggle Pills */}
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto select-none">
              <button
                type="button"
                onClick={() => setTrendMode("registrations")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  trendMode === "registrations"
                    ? "bg-[#FFD600] text-[#172033] border border-[#E5C200]"
                    : "bg-[#FFFDF7] text-[#172033] border border-[#DDD6C5] hover:bg-[#FAF4E6]"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Registrations</span>
              </button>
              <button
                type="button"
                onClick={() => setTrendMode("checkins")}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  trendMode === "checkins"
                    ? "bg-[#FFD600] text-[#172033] border border-[#E5C200]"
                    : "bg-[#FFFDF7] text-[#172033] border border-[#DDD6C5] hover:bg-[#FAF4E6]"
                }`}
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                <span>Check-ins</span>
              </button>
            </div>
          </div>

          {/* Y-Axis + Horizontal Gridlines + Flat-Bottom Rounded-Top Cobalt Bars */}
          <div className="mt-6">
            <div className="flex gap-3">
              {/* Y-Axis Labels */}
              <div className="flex h-52 flex-col justify-between text-right pr-1 select-none shrink-0">
                {yTicks.map((tick) => (
                  <span
                    key={tick}
                    className="text-[11px] font-bold text-[#172033]/80 tabular-nums leading-none"
                  >
                    {tick}
                  </span>
                ))}
              </div>

              {/* Plot Area */}
              <div className="relative flex-1 h-52">
                {/* Horizontal Gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                >
                  {yTicks.map((tick) => (
                    <div
                      key={`grid-${tick}`}
                      className={`w-full border-t ${
                        tick === 0
                          ? "border-[#CFC7B5]"
                          : "border-[#E8E1D1]"
                      }`}
                    />
                  ))}
                </div>

                {/* Bars */}
                <div className="relative z-10 flex h-full items-end justify-between gap-2 sm:gap-4 px-2 sm:px-4">
                  {DAYS_OF_WEEK.map((day, idx) => {
                    const count = activeCounts[idx] || 0;
                    const heightPct =
                      count === 0
                        ? 0
                        : Math.min(100, Math.max(4, (count / yMax) * 100));

                    return (
                      <div
                        key={`${trendMode}-${day}`}
                        tabIndex={0}
                        role="graphics-symbol"
                        aria-label={`${day}: ${count} ${
                          trendMode === "registrations"
                            ? "registrations"
                            : "check-ins"
                        }`}
                        onMouseEnter={() => setHoveredBarIdx(idx)}
                        onMouseLeave={() => setHoveredBarIdx(null)}
                        onFocus={() => setHoveredBarIdx(idx)}
                        onBlur={() => setHoveredBarIdx(null)}
                        className="group relative flex flex-1 flex-col items-center justify-end h-full focus-visible:outline-none"
                      >
                        {hoveredBarIdx === idx && (
                          <div className="absolute -top-8 z-20 whitespace-nowrap rounded-full bg-[#172033] px-2.5 py-0.5 text-[10px] font-bold text-[#FFFDF7] pointer-events-none select-none">
                            {count}{" "}
                            {trendMode === "registrations"
                              ? "registered"
                              : "checked in"}
                          </div>
                        )}

                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full max-w-[38px] rounded-t-[6px] rounded-b-none transition-all duration-300 ${
                            count > 0
                              ? "bg-[#1769E8] hover:bg-[#1258C7] cursor-pointer"
                              : "bg-transparent"
                          } ${
                            hoveredBarIdx === idx && count > 0
                              ? "ring-2 ring-[#1769E8]/30"
                              : ""
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Day Labels */}
            <div className="flex gap-3 mt-2.5">
              <div className="w-7 shrink-0" aria-hidden="true" />
              <div className="flex flex-1 items-center justify-between gap-2 sm:gap-4 px-2 sm:px-4">
                {DAYS_OF_WEEK.map((day, idx) => (
                  <div key={`lbl-${day}`} className="flex-1 text-center">
                    <span
                      className={`text-xs font-bold transition-colors ${
                        hoveredBarIdx === idx
                          ? "text-[#1769E8]"
                          : "text-[#172033]"
                      }`}
                    >
                      {day}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Live Event Throughput Card */}
        <div className="lg:col-span-5 relative overflow-visible flex flex-col justify-between rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none">
          {/* Decorative Corner Accents clipped cleanly inside inner wrapper */}
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none rounded-2xl"
          >
            {/* Memphis Top-Left Cobalt Quarter-Circle */}
            <svg
              aria-hidden="true"
              viewBox="0 0 56 56"
              fill="none"
              className="pointer-events-none absolute left-0 top-[68px] h-14 w-14 select-none"
            >
              <path d="M 0 0 L 44 0 A 44 44 0 0 1 0 44 Z" fill="#1769E8" />
            </svg>

            {/* Memphis Right-Edge Coral Semicircle */}
            <svg
              aria-hidden="true"
              viewBox="0 0 44 88"
              fill="none"
              className="pointer-events-none absolute right-0 top-[46%] h-20 w-10 select-none"
            >
              <path d="M 44 0 A 44 44 0 0 0 44 88 Z" fill="#F04438" />
            </svg>
          </div>

          {/* Header (z-10 keeps trigger below sticky z-40 mobile Topbar; CustomSelect menu portals at z-[9999]) */}
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="h-4 w-4 text-[#172033] shrink-0 stroke-[2]" />
              <h3 className="text-[15.5px] xl:text-[17px] font-black tracking-tight text-[#172033] whitespace-nowrap">
                Live Event Throughput
              </h3>
            </div>

            {throughputEvents.length > 0 && (
              <div className="w-full sm:w-40 xl:w-48 shrink-0">
                <CustomSelect
                  options={throughputEvents.map((evt, idx) => ({
                    value: String(idx),
                    label: evt.name,
                  }))}
                  value={String(safeThroughputIdx)}
                  onChange={(val) => setThroughputIdx(Number(val))}
                />
              </div>
            )}
          </div>

          {!currentThroughput ? (
            <div className="relative z-10 my-10 rounded-xl border border-dashed border-[#DDD6C5] bg-[#FFF9EF] p-8 text-center text-xs font-medium text-[#5C6475]">
              No active events in scope for throughput analysis.
            </div>
          ) : (
            <>
              {/* Semicircular Sunburst Arc Gauge + 3 Cobalt Sunburst Ray Dashes */}
              <div className="relative z-10 my-5 flex flex-col items-center justify-center">
                <div className="relative flex h-36 w-64 items-center justify-center">
                  {/* 3 Cobalt Sunburst Ray Dashes at Top-Right */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 40 40"
                    fill="none"
                    className="pointer-events-none absolute right-3 top-1 h-9 w-9 select-none"
                  >
                    <line
                      x1="6"
                      y1="14"
                      x2="10"
                      y2="3"
                      stroke="#1769E8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="15"
                      y1="20"
                      x2="26"
                      y2="11"
                      stroke="#1769E8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <line
                      x1="19"
                      y1="29"
                      x2="32"
                      y2="27"
                      stroke="#1769E8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>

                  <svg className="h-32 w-60 overflow-visible" viewBox="0 0 200 105">
                    {/* Background Warm Ivory Track */}
                    <path
                      d="M 25 100 A 75 75 0 0 1 175 100"
                      fill="none"
                      stroke="#EFE9DA"
                      strokeWidth="22"
                      strokeLinecap="butt"
                    />
                    {/* Sunburst Active Progress Arc */}
                    <motion.path
                      d="M 25 100 A 75 75 0 0 1 175 100"
                      fill="none"
                      stroke="#FFD600"
                      strokeWidth="22"
                      strokeLinecap="butt"
                      strokeDasharray={gaugeTotalLength}
                      initial={{ strokeDashoffset: gaugeTotalLength }}
                      animate={{ strokeDashoffset: gaugeOffset }}
                      transition={{ duration: 0.9, ease: "easeOut" }}
                    />
                  </svg>

                  {/* Centered Metric */}
                  <div className="absolute bottom-1 flex flex-col items-center justify-center">
                    <span className="text-[36px] font-black tracking-tight text-[#172033] leading-none tabular-nums">
                      {currentThroughput.progress}%
                    </span>
                    <span className="mt-1 text-xs font-semibold text-[#5C6475]">
                      Checked in
                    </span>
                  </div>
                </div>

                {/* Bordered Competition Stages Pill */}
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 py-1 text-xs font-bold text-[#172033]">
                  <Target className="h-3.5 w-3.5 text-[#172033]" />
                  <span>{currentThroughput.activeRound}</span>
                </div>
              </div>

              {/* Single Bordered 2-Column Summary Pill with Vertical Divider + CTA */}
              <div className="relative z-10 space-y-2.5">
                <div className="grid grid-cols-2 divide-x divide-[#E8E1D1] rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7]">
                  <div className="flex items-center justify-center gap-2.5 px-3 py-2.5">
                    <Users className="h-4 w-4 text-[#172033] shrink-0" />
                    <div className="min-w-0 text-left">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#5C6475] truncate">
                        VERIFIED CHECK-INS
                      </span>
                      <span className="block text-sm font-black text-[#172033] tabular-nums leading-tight">
                        {currentThroughput.checkedIn} /{" "}
                        {currentThroughput.totalRegistered}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 px-3 py-2.5">
                    <Layers className="h-4 w-4 text-[#172033] shrink-0" />
                    <div className="min-w-0 text-left">
                      <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#5C6475] truncate">
                        FORMAT
                      </span>
                      <span className="block text-sm font-black text-[#172033] truncate leading-tight">
                        {currentThroughput.teamsAdvanced}
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  href={
                    currentThroughput.id
                      ? `/rounds?event=${encodeURIComponent(currentThroughput.id)}`
                      : "/rounds"
                  }
                  className="block"
                >
                  <Button
                    variant="outline"
                    className="w-full rounded-full border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] hover:border-[#C9C0AC] gap-1.5 h-10 shadow-none"
                  >
                    <span>Manage Round Progression</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Department & Academic Affiliation Breakdown */}
      <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[#E8E1D1]">
          <div className="flex items-start gap-2.5">
            <GraduationCap className="h-5 w-5 text-[#172033] mt-0.5 shrink-0 stroke-[2]" />
            <div>
              <h3 className="text-[17px] font-black tracking-tight text-[#172033]">
                Department &amp; Academic Affiliation Breakdown
              </h3>
              <p className="text-xs font-medium text-[#5C6475] mt-0.5">
                Participant representation across academic departments.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 py-1 text-xs font-bold text-[#172033] tabular-nums">
            {Object.keys(deptCounts).length}{" "}
            {Object.keys(deptCounts).length === 1
              ? "department"
              : "departments"}
          </span>
        </div>

        {Object.keys(deptCounts).length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DDD6C5] bg-[#FFF9EF] p-8 text-center text-xs font-medium text-[#5C6475]">
            No department registrations recorded in the current scope.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(deptCounts).map(([dept, count], idx) => {
              const pct =
                totalRegistered > 0
                  ? Math.round((count / totalRegistered) * 100)
                  : 0;
              return (
                <div
                  key={dept}
                  className="rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className="font-extrabold text-[#172033] truncate"
                      title={dept}
                    >
                      {dept}
                    </span>
                    <span className="font-bold text-[#172033] tabular-nums shrink-0">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#EFE9DA] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        deptBarColors[idx % deptBarColors.length]
                      }`}
                      style={{ width: `${count > 0 ? Math.max(pct, 5) : 0}%` }}
                    />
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
