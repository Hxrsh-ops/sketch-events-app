"use client";

import { useState, useEffect } from "react";
import {
  TrendingUp,
  Users,
  Award,
  Clock,
  BarChart3,
  Calendar,
  CheckCircle2,
  PieChart,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { ModuleHeroBanner, KpiMetricCard } from "@/components/theme/memphis-ui";
import { RegistrationAnalytics } from "@/components/dashboard/registration-analytics";
import { EventProgressGauge } from "@/components/dashboard/event-progress-gauge";
import { MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { EventItem, Participant, CertificateRecord } from "@/types";
import { getStoredEvents, getAllParticipants, getStoredCertificates } from "@/lib/registration-store";

interface AnalyticsClientProps {
  initialEvents: EventItem[];
  initialParticipants: Participant[];
  initialCertificates?: CertificateRecord[];
  isPreview: boolean;
}

export default function AnalyticsClient({
  initialEvents,
  initialParticipants,
  initialCertificates = [],
  isPreview,
}: AnalyticsClientProps) {
  const [events, setEvents] = useState<EventItem[]>(
    initialEvents.length > 0 ? initialEvents : (isPreview ? MOCK_EVENTS : [])
  );
  const [participants, setParticipants] = useState<Participant[]>(
    initialParticipants.length > 0 ? initialParticipants : (isPreview ? MOCK_PARTICIPANTS : [])
  );
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    initialCertificates
  );
  const [selectedEventId, setSelectedEventId] = useState("all");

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
  const filteredAttendees = (
    selectedEventId === "all"
      ? participants
      : participants.filter((p) => p.eventId === selectedEventId)
  ).filter((p) => p.status !== "cancelled");

  const totalRegistered = filteredAttendees.length;
  const totalCheckedIn = filteredAttendees.filter((p) => p.attendanceStatus === "checked_in").length;
  const overallTurnout =
    totalRegistered > 0 ? `${Math.round((totalCheckedIn / totalRegistered) * 100)}%` : "0%";

  // Normalize equivalent department names (e.g., "CSE" / "Computer Science" -> "Computer Science & Engineering (CSE)")
  const normalizeDept = (raw?: string) => {
    const clean = (raw || "").trim();
    if (!clean) return "General / Other";
    const lower = clean.toLowerCase();
    if (lower === "cse" || lower === "computer science" || lower === "cse core" || lower.startsWith("computer science & engineering")) {
      return "Computer Science & Engineering (CSE)";
    }
    if (lower === "ece" || lower.startsWith("electronics & communication")) {
      return "Electronics & Communication Engineering (ECE)";
    }
    if (lower === "it" || lower.startsWith("information technology")) {
      return "Information Technology (IT)";
    }
    return clean;
  };

  // Department distribution
  const deptCounts: Record<string, number> = {};
  filteredAttendees.forEach((p) => {
    const dept = normalizeDept(p.department);
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
  });

  const filteredCerts =
    selectedEventId === "all"
      ? certificates
      : certificates.filter((c) => c.eventId === selectedEventId);
  const totalCertificatesIssued =
    filteredCerts.length > 0
      ? filteredCerts.length
      : 0;

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1440px] mx-auto text-[#172033]">
      {/* Sunburst Memphis Hero Banner */}
      <ModuleHeroBanner
        title="Analytics"
        description="Registration trends, check-in rates, and department breakdown."
        badge={
          isPreview ? (
            <Badge variant="outline" className="text-[10px] uppercase font-bold bg-white/90 border-[#172033]/20 text-[#172033]">
              Preview
            </Badge>
          ) : undefined
        }
        action={
          <div className="w-full sm:w-64">
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#172033]/80 mb-1">
              Analytics Scope
            </label>
            <CustomSelect
              options={eventOptions}
              value={selectedEventId}
              onChange={setSelectedEventId}
            />
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiMetricCard
          label="Overall Turnout"
          value={overallTurnout}
          subtitle="Verified at terminal"
          icon={TrendingUp}
          tone="lavender"
          corner="sunburst"
        />
        <KpiMetricCard
          label="Active Registrations"
          value={totalRegistered}
          subtitle="In current scope"
          icon={Users}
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
          label="Certificates Issued"
          value={totalCertificatesIssued}
          subtitle="100% delivery rate"
          icon={Award}
          tone="sunburst"
          corner="coral"
        />
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <RegistrationAnalytics participants={filteredAttendees} isPreview={isPreview} />
        </div>
        <div className="lg:col-span-5">
          <EventProgressGauge events={events} participants={filteredAttendees} isPreview={isPreview} />
        </div>
      </div>

      {/* Department Engagement Breakdown */}
      <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 shadow-[0_1px_3px_rgba(23,32,51,0.04)]">
        <div className="flex items-center justify-between border-b border-[#F1ECE0] pb-3.5 mb-5">
          <div>
            <h3 className="text-base font-extrabold text-[#172033] flex items-center gap-2">
              <PieChart className="h-4 w-4 text-[#172033]" />
              Department &amp; Academic Affiliation Breakdown
            </h3>
            <p className="text-xs text-[#5B6475] mt-0.5">
              Participant representation across academic departments.
            </p>
          </div>
          <span className="rounded-full border border-[#E6DEC8] bg-[#FFF9EF] px-3 py-1 text-xs font-bold text-[#172033]">
            {Object.keys(deptCounts).length} departments
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {Object.entries(deptCounts).map(([dept, count], idx) => {
            const pct = Math.round((count / totalRegistered) * 100) || 0;
            const barColors = ["bg-[#F04438]", "bg-[#FFD600]", "bg-[#1769E8]", "bg-[#43A66B]"];
            return (
              <div key={dept} className="rounded-xl border border-[#E6DEC8] bg-[#FFFDF8] p-4 space-y-2.5">
                <div className="flex justify-between gap-2 text-xs">
                  <span className="font-bold text-[#172033] truncate">{dept}</span>
                  <span className="font-bold text-[#172033] tabular-nums shrink-0">{count} ({pct}%)</span>
                </div>
                <div className="h-2.5 w-full bg-[#F1ECE0] rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${barColors[idx % barColors.length]}`} style={{ width: `${Math.max(pct, 5)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
