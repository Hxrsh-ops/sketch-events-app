"use client";

import { useState, useEffect } from "react";
import {
  Download,
  FileCode,
  Shield,
  CheckCircle2,
  Users,
  Award,
  Clock,
  Layers,
  Database,
  Trophy,
  FileText,
  QrCode,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  MemphisHeroBanner,
  MemphisCornerAccent,
} from "@/components/theme/memphis-ui";
import {
  MOCK_EVENTS,
  MOCK_PARTICIPANTS,
  MOCK_TEAMS,
  MOCK_CERTIFICATES,
  MOCK_RECENT_ACTIVITY,
} from "@/lib/mock-data";
import {
  getStoredEvents,
  getAllParticipants,
  getAllTeams,
  getStoredCertificates,
  getStoredAuditLogs,
} from "@/lib/registration-store";
import {
  EventItem,
  Participant,
  Team,
  CertificateRecord,
  AuditLogEntry,
} from "@/types";

interface ExportsClientProps {
  initialEvents: EventItem[];
  initialParticipants: Participant[];
  initialTeams: Team[];
  initialCertificates?: CertificateRecord[];
  initialAuditLogs?: AuditLogEntry[];
  canExportAudit?: boolean;
  isPreview: boolean;
}

export default function ExportsClient({
  initialEvents,
  initialParticipants,
  initialTeams,
  initialCertificates = [],
  initialAuditLogs = [],
  canExportAudit = false,
  isPreview,
}: ExportsClientProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>("all");
  const [lastExportMessage, setLastExportMessage] = useState<string | null>(
    null
  );

  // Load live data from preview store or server props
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
  const [teams, setTeams] = useState<Team[]>(
    initialTeams.length > 0 ? initialTeams : isPreview ? MOCK_TEAMS : []
  );
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    initialCertificates.length > 0
      ? initialCertificates
      : isPreview
        ? MOCK_CERTIFICATES
        : []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(
    canExportAudit
      ? initialAuditLogs.length > 0
        ? initialAuditLogs
        : isPreview
        ? MOCK_RECENT_ACTIVITY
        : []
      : []
  );

  useEffect(() => {
    if (isPreview) {
      const syncData = () => {
        setEvents(getStoredEvents());
        setParticipants(getAllParticipants());
        setTeams(getAllTeams());
        setCertificates(getStoredCertificates());
        if (canExportAudit) {
          setAuditLogs(getStoredAuditLogs());
        } else {
          setAuditLogs([]);
        }
      };
      syncData();

      window.addEventListener("sketch_store_updated", syncData);
      return () => window.removeEventListener("sketch_store_updated", syncData);
    }
  }, [isPreview, canExportAudit]);

  // Helper to trigger browser file download
  const triggerDownload = (
    content: string,
    filename: string,
    mimeType: string
  ) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Helper to escape CSV cell with spreadsheet formula injection protection
  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    let str = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (
      str.includes(",") ||
      str.includes('"') ||
      str.includes("\n") ||
      str.includes("\r")
    ) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return `"${str}"`;
  };

  // 1. Export Attendance & Check-in Roster CSV
  const exportAttendanceRoster = () => {
    const attendees =
      selectedEventId === "all"
        ? participants
        : participants.filter((p) => p.eventId === selectedEventId);

    const headers = [
      "Registration ID",
      "Full Name",
      "Email Address",
      "Phone",
      "Event ID",
      "Event Title",
      "Department",
      "Year",
      "Team Name",
      "Registration Status",
      "Attendance Status",
      "Checked-In Timestamp",
      "QR Credential ID",
    ];

    const rows = attendees.map((p) => [
      escapeCsv(p.registrationId),
      escapeCsv(p.name),
      escapeCsv(p.email),
      escapeCsv(p.phone || ""),
      escapeCsv(p.eventId),
      escapeCsv(p.eventTitle),
      escapeCsv(p.department || ""),
      escapeCsv(p.year || ""),
      escapeCsv(p.teamName || "Individual"),
      escapeCsv(p.status),
      escapeCsv(p.attendanceStatus),
      escapeCsv(p.checkedInAt || "N/A"),
      escapeCsv(p.qrCredentialId),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\r\n");
    const filename = `sketch_attendance_roster_${selectedEventId}_${Date.now()}.csv`;
    triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
    setLastExportMessage(
      `Successfully exported ${attendees.length} attendance records to "${filename}".`
    );
  };

  // 2. Export Participants Directory (CSV & JSON) with Custom Form Responses
  const exportParticipants = (format: "csv" | "json") => {
    const attendees =
      selectedEventId === "all"
        ? participants
        : participants.filter((p) => p.eventId === selectedEventId);

    if (format === "json") {
      const jsonContent = JSON.stringify(
        {
          exportMeta: {
            platform: "SketchHUB Event Operations Platform",
            mode: isPreview ? "Client Preview Export" : "Production Export",
            exportedAt: new Date().toISOString(),
            eventScope: selectedEventId,
            recordCount: attendees.length,
          },
          data: attendees.map((p) => ({
            id: p.id,
            registrationId: p.registrationId,
            name: p.name,
            email: p.email,
            phone: p.phone || null,
            department: p.department || null,
            year: p.year || null,
            eventId: p.eventId,
            eventTitle: p.eventTitle,
            teamId: p.teamId || null,
            teamName: p.teamName || "Individual",
            registeredAt: p.registeredAt,
            attendanceStatus: p.attendanceStatus,
            checkedInAt: p.checkedInAt || null,
            qrCredentialId: p.qrCredentialId,
            customResponses: p.customAnswers || {},
          })),
        },
        null,
        2
      );
      const filename = `sketch_participants_${selectedEventId}_${Date.now()}.json`;
      triggerDownload(jsonContent, filename, "application/json");
      setLastExportMessage(
        `Successfully exported ${attendees.length} participant records to "${filename}".`
      );
    } else {
      const customFieldKeysSet = new Set<string>();
      attendees.forEach((p) => {
        if (p.customAnswers) {
          Object.keys(p.customAnswers).forEach((k) =>
            customFieldKeysSet.add(k)
          );
        }
      });
      const customFieldKeys = Array.from(customFieldKeysSet);

      const baseHeaders = [
        "ID",
        "Registration ID",
        "Name",
        "Email",
        "Phone",
        "Department",
        "Academic Year",
        "Event ID",
        "Event Title",
        "Team ID",
        "Team Name",
        "Registered At",
        "Attendance Status",
      ];

      const customHeaders = customFieldKeys.map((key) => {
        const cleanLabel = key
          .replace(/^f_[a-z]+_/, "")
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        return `[Response] ${cleanLabel}`;
      });

      const allHeaders = [...baseHeaders, ...customHeaders];

      const rows = attendees.map((p) => {
        const baseValues = [
          escapeCsv(p.id),
          escapeCsv(p.registrationId),
          escapeCsv(p.name),
          escapeCsv(p.email),
          escapeCsv(p.phone || ""),
          escapeCsv(p.department || ""),
          escapeCsv(p.year || ""),
          escapeCsv(p.eventId),
          escapeCsv(p.eventTitle),
          escapeCsv(p.teamId || ""),
          escapeCsv(p.teamName || "Individual"),
          escapeCsv(p.registeredAt),
          escapeCsv(p.attendanceStatus),
        ];

        const customValues = customFieldKeys.map((key) => {
          const val = p.customAnswers ? p.customAnswers[key] : undefined;
          if (Array.isArray(val)) return escapeCsv(val.join("; "));
          if (typeof val === "boolean") return escapeCsv(val ? "Yes" : "No");
          return escapeCsv(val !== undefined && val !== null ? val : "");
        });

        return [...baseValues, ...customValues];
      });

      const csvContent = [
        allHeaders.join(","),
        ...rows.map((r) => r.join(",")),
      ].join("\r\n");
      const filename = `sketch_participants_${selectedEventId}_${Date.now()}.csv`;
      triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
      setLastExportMessage(
        `Successfully exported ${attendees.length} participant records to "${filename}".`
      );
    }
  };

  // 3. Export Teams & Rosters CSV
  const exportTeams = () => {
    const targetTeams =
      selectedEventId === "all"
        ? teams
        : teams.filter((t) => t.eventId === selectedEventId);

    const headers = [
      "Team ID",
      "Team Name",
      "Event ID",
      "Event Title",
      "Captain Name",
      "Captain Email",
      "Current Members",
      "Max Capacity",
      "Status",
      "Registered At",
    ];

    const rows = targetTeams.map((t) => [
      escapeCsv(t.id),
      escapeCsv(t.name),
      escapeCsv(t.eventId),
      escapeCsv(t.eventTitle),
      escapeCsv(t.captainName),
      escapeCsv(t.captainEmail),
      escapeCsv(t.memberCount),
      escapeCsv(t.maxMembers),
      escapeCsv(t.status),
      escapeCsv(t.registeredAt),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\r\n");
    const filename = `sketch_teams_roster_${Date.now()}.csv`;
    triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
    setLastExportMessage(
      `Successfully exported ${targetTeams.length} team records to "${filename}".`
    );
  };

  // 4. Export Certificates Log CSV
  const exportCertificates = () => {
    const certs =
      selectedEventId === "all"
        ? certificates
        : certificates.filter((c) => c.eventId === selectedEventId);

    const headers = [
      "Certificate ID",
      "Certificate Number",
      "Recipient Name",
      "Recipient Email",
      "Event ID",
      "Event Title",
      "Issued Timestamp",
      "Status",
    ];

    const rows = certs.map((c) => [
      escapeCsv(c.id),
      escapeCsv(c.certificateNumber),
      escapeCsv(c.recipientName),
      escapeCsv(c.recipientEmail),
      escapeCsv(c.eventId),
      escapeCsv(c.eventTitle),
      escapeCsv(c.issuedAt),
      escapeCsv(c.status),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\r\n");
    const filename = `sketch_certificates_log_${Date.now()}.csv`;
    triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
    setLastExportMessage(
      `Successfully exported ${certs.length} certificate records to "${filename}".`
    );
  };

  // 5. Export Audit Trail JSON
  const exportAuditTrail = () => {
    const jsonContent = JSON.stringify(
      {
        exportMeta: {
          platform: "SketchHUB Event Operations Platform",
          mode: isPreview
            ? "Client Preview Audit Trail"
            : "Production Audit Trail",
          exportedAt: new Date().toISOString(),
          recordCount: auditLogs.length,
        },
        logs: auditLogs,
      },
      null,
      2
    );
    const filename = `sketch_audit_trail_${Date.now()}.json`;
    triggerDownload(jsonContent, filename, "application/json");
    setLastExportMessage(
      `Successfully exported ${auditLogs.length} audit records to "${filename}".`
    );
  };

  const eventOptions = [
    { value: "all", label: "All Events Combined" },
    ...events.map((e) => ({ value: e.id, label: e.title })),
  ];

  const scopedParticipantsCount =
    selectedEventId === "all"
      ? participants.length
      : participants.filter((p) => p.eventId === selectedEventId).length;
  const scopedTeamsCount =
    selectedEventId === "all"
      ? teams.length
      : teams.filter((t) => t.eventId === selectedEventId).length;
  const scopedCertsCount =
    selectedEventId === "all"
      ? certificates.length
      : certificates.filter((c) => c.eventId === selectedEventId).length;

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1440px] mx-auto text-[#172033]">
      {/* Full-Bleed Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        kicker="SKETCHHUB WORKSPACE / EXPORTS"
        title="Exports & Data Reports"
        showAccentDash={false}
        description="Generate client-side CSV rosters, structured JSON archives, and compliance logs from current operational dataset."
        className="[&>div>div:first-child>p]:hidden sm:[&>div>div:first-child>p]:block"
        badge={
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider ${
              isPreview
                ? "bg-[#FFFDF7] text-[#172033] border border-[#172033]/20"
                : "bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]"
            }`}
          >
            {isPreview ? "PREVIEW MODE" : "PRODUCTION LIVE"}
          </span>
        }
        action={
          <div className="w-full sm:w-64">
            <label className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#172033] mb-1">
              EXPORT EVENT SCOPE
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

      {/* Success Receipt Banner */}
      {lastExportMessage && (
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#172033] text-[#FFFDF7] px-5 py-3.5 text-xs flex items-center justify-between shadow-none">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FFD600]" />
            <span className="font-semibold">{lastExportMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastExportMessage(null)}
            className="text-[11px] text-[#FFFDF7]/75 hover:text-[#FFFDF7] underline ml-3 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Privacy & Data Integrity Notice Banner */}
      <div className="rounded-2xl border border-[#DDD6C5] bg-[#F3F0FE] p-3.5 sm:p-4 text-xs text-[#172033] flex items-start sm:items-center gap-3 sm:gap-3.5 shadow-none">
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-[#E4DCFC] text-[#172033]">
          <Shield className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2]" />
        </div>
        <div className="min-w-0">
          <strong className="font-extrabold text-[12.5px] sm:text-[13px] text-[#172033] block">
            Privacy &amp; Data Integrity Notice:
          </strong>
          <p className="mt-0.5 text-[11.5px] sm:text-xs font-medium text-[#475063] leading-snug sm:leading-relaxed">
            All files are generated on-demand from the live operations dataset
            with RFC 4180 compliant CSV quoting and ISO 8601 timestamps.
          </p>
        </div>
      </div>

      {/* Export Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {/* Card 1: Attendance & Check-in Roster */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors hover:border-[#C9C0AC]">
          <MemphisCornerAccent variant="sunburst" />
          <div className="relative z-10 flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#FEF08A] text-[#172033]">
              <QrCode className="h-5 w-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0 pr-5 sm:pr-8">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h3 className="text-[14px] sm:text-[15px] font-extrabold text-[#172033] leading-snug">
                  Attendance &amp; Check-in Roster
                </h3>
                <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#172033] shrink-0">
                  CSV
                </span>
              </div>
              <p className="text-xs font-medium text-[#5C6475] mt-1.5 leading-relaxed">
                Complete check-in records with verification timestamps,
                attendance statuses, departments, and QR pass identifiers for
                the selected event scope.
              </p>
            </div>
          </div>

          <div className="border-t border-[#E8E1D1] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6475]">
              <Layers className="h-4 w-4 text-[#172033]" />
              <span>
                Scope:{" "}
                <strong className="text-[#172033]">
                  {selectedEventId === "all" ? "All Events" : "Selected Event"}
                </strong>
              </span>
            </span>
            <Button
              variant="default"
              size="sm"
              className="w-full sm:w-auto justify-center rounded-xl h-9 px-4 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-1.5 shadow-none"
              onClick={exportAttendanceRoster}
            >
              <Download className="h-3.5 w-3.5 text-[#FFFDF7]" />
              <span>Download CSV</span>
            </Button>
          </div>
        </div>

        {/* Card 2: Registered Participants Directory */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors hover:border-[#C9C0AC]">
          <MemphisCornerAccent variant="coral" />
          <div className="relative z-10 flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1E40AF]">
              <Users className="h-5 w-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0 pr-5 sm:pr-8">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h3 className="text-[14px] sm:text-[15px] font-extrabold text-[#172033] leading-snug">
                  Registered Participants Directory
                </h3>
                <div className="flex gap-1.5 shrink-0">
                  <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#172033]">
                    CSV
                  </span>
                  <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6]">
                    JSON
                  </span>
                </div>
              </div>
              <p className="text-xs font-medium text-[#5C6475] mt-1.5 leading-relaxed">
                Full student registration archive with names, university email
                addresses, departments, academic years, and team affiliations.
              </p>
            </div>
          </div>

          <div className="border-t border-[#E8E1D1] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6475]">
              <Database className="h-4 w-4 text-[#172033]" />
              <span>
                <strong className="font-mono tabular-nums text-[#172033]">
                  {scopedParticipantsCount}
                </strong>{" "}
                total records
              </span>
            </span>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto justify-center rounded-xl h-9 px-3.5 border-[#172033]/30 bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] text-xs font-bold gap-1.5 shadow-none"
                onClick={() => exportParticipants("json")}
              >
                <FileCode className="h-3.5 w-3.5" />
                <span>JSON</span>
              </Button>
              <Button
                variant="default"
                size="sm"
                className="w-full sm:w-auto justify-center rounded-xl h-9 px-4 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-1.5 shadow-none"
                onClick={() => exportParticipants("csv")}
              >
                <Download className="h-3.5 w-3.5 text-[#FFFDF7]" />
                <span>CSV</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Card 3: Teams & Roster Registry */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors hover:border-[#C9C0AC]">
          <MemphisCornerAccent variant="cobalt" />
          <div className="relative z-10 flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#4C1D95]">
              <Trophy className="h-5 w-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0 pr-5 sm:pr-8">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h3 className="text-[14px] sm:text-[15px] font-extrabold text-[#172033] leading-snug">
                  Teams &amp; Roster Registry
                </h3>
                <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#172033] shrink-0">
                  CSV
                </span>
              </div>
              <p className="text-xs font-medium text-[#5C6475] mt-1.5 leading-relaxed">
                Hackathon and design sprint team rosters, captain contacts, slot
                capacity, and roster completeness indicators.
              </p>
            </div>
          </div>

          <div className="border-t border-[#E8E1D1] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6475]">
              <Users className="h-4 w-4 text-[#172033]" />
              <span>
                <strong className="font-mono tabular-nums text-[#172033]">
                  {scopedTeamsCount}
                </strong>{" "}
                team records
              </span>
            </span>
            <Button
              variant="default"
              size="sm"
              className="w-full sm:w-auto justify-center rounded-xl h-9 px-4 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-1.5 shadow-none"
              onClick={exportTeams}
            >
              <Download className="h-3.5 w-3.5 text-[#FFFDF7]" />
              <span>Download CSV</span>
            </Button>
          </div>
        </div>

        {/* Card 4: Certificate Issuance & Verification Log */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors hover:border-[#C9C0AC]">
          <MemphisCornerAccent variant="sunburst" />
          <div className="relative z-10 flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
              <Award className="h-5 w-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0 pr-5 sm:pr-8">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h3 className="text-[14px] sm:text-[15px] font-extrabold text-[#172033] leading-snug">
                  Certificate Issuance &amp; Verification Log
                </h3>
                <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#172033] shrink-0">
                  CSV
                </span>
              </div>
              <p className="text-xs font-medium text-[#5C6475] mt-1.5 leading-relaxed">
                Issued credentials serials, recipient names, event titles, and
                issuance dates for verified participants.
              </p>
            </div>
          </div>

          <div className="border-t border-[#E8E1D1] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6475]">
              <FileText className="h-4 w-4 text-[#172033]" />
              <span>
                <strong className="font-mono tabular-nums text-[#172033]">
                  {scopedCertsCount}
                </strong>{" "}
                issued credentials
              </span>
            </span>
            <Button
              variant="default"
              size="sm"
              className="w-full sm:w-auto justify-center rounded-xl h-9 px-4 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-1.5 shadow-none"
              onClick={exportCertificates}
            >
              <Download className="h-3.5 w-3.5 text-[#FFFDF7]" />
              <span>Download CSV</span>
            </Button>
          </div>
        </div>

        {/* Card 5: Administrative Audit Log Archive (Full-Width, Master Admin with audit:view only) */}
        {canExportAudit && (
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none flex flex-col justify-between space-y-4 sm:space-y-5 transition-colors hover:border-[#C9C0AC] md:col-span-2">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#172033]">
              <Clock className="h-5 w-5 stroke-[2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h3 className="text-[14px] sm:text-[15px] font-extrabold text-[#172033] leading-snug">
                  Administrative Audit Log Archive
                </h3>
                <span className="rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B21B6] shrink-0">
                  JSON
                </span>
              </div>
              <p className="text-xs font-medium text-[#5C6475] mt-1.5 leading-relaxed">
                Complete JSON log containing actor identities, action
                descriptors, target entities, and payloads for security and
                compliance reviews.
              </p>
            </div>
          </div>

          <div className="border-t border-[#E8E1D1] pt-3.5 sm:pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C6475]">
              <Calendar className="h-4 w-4 text-[#172033]" />
              <span>
                <strong className="font-mono tabular-nums text-[#172033]">
                  {auditLogs.length}
                </strong>{" "}
                recent activity events
              </span>
            </span>
            <Button
              variant="default"
              size="sm"
              className="w-full sm:w-auto justify-center rounded-xl h-9 px-4 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-1.5 shadow-none"
              onClick={exportAuditTrail}
            >
              <FileCode className="h-3.5 w-3.5 text-[#FFFDF7]" />
              <span>Export Audit JSON</span>
            </Button>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
