"use client";

import { useState, useEffect } from "react";
import {
  Search,
  Shield,
  Download,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  MemphisHeroBanner,
  MemphisFilterPill,
} from "@/components/theme/memphis-ui";
import { SlideOver } from "@/components/ui/slide-over";
import { EmptyState } from "@/components/feedback/feedback-states";
import { MOCK_RECENT_ACTIVITY } from "@/lib/mock-data";
import { AuditLogEntry } from "@/types";
import { getStoredAuditLogs } from "@/lib/registration-store";

interface AuditClientProps {
  initialLogs: AuditLogEntry[];
  isPreview: boolean;
}

function formatAuditTimestamp(ts: string): string {
  const parsed = new Date(ts);
  if (isNaN(parsed.getTime())) return ts;
  return `${parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  })} UTC`;
}

export default function AuditClient({
  initialLogs,
  isPreview,
}: AuditClientProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>(
    initialLogs.length > 0 ? initialLogs : isPreview ? MOCK_RECENT_ACTIVITY : []
  );
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  useEffect(() => {
    if (isPreview) {
      const handleSync = () => {
        setLogs(getStoredAuditLogs());
      };
      window.addEventListener("sketch_store_updated", handleSync);
      return () =>
        window.removeEventListener("sketch_store_updated", handleSync);
    }
  }, [isPreview]);

  const checkinCount = logs.filter(
    (l) =>
      l.action.toLowerCase().includes("attendance") ||
      l.action.toLowerCase().includes("check")
  ).length;

  const filterTabs = [
    { id: "all", label: "All Audit Trails", count: logs.length },
    { id: "checkin", label: "Check-in Desk", count: checkinCount },
    {
      id: "privileged",
      label: "Privileged Actions",
      count: Math.max(0, logs.length - checkinCount),
    },
  ];

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.actorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.target.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.details.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;
    if (activeTab === "checkin")
      return (
        log.action.toLowerCase().includes("attendance") ||
        log.action.toLowerCase().includes("check")
      );
    if (activeTab === "privileged")
      return !log.action.toLowerCase().includes("attendance");
    return true;
  });

  // Client CSV export
  const handleExportAuditCsv = () => {
    const headers = [
      "Timestamp",
      "Administrator",
      "Email",
      "Action",
      "Target Entity",
      "Details",
    ];
    const escapeCsv = (val: unknown) => {
      let str = String(val ?? "");
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return `"${str}"`;
    };

    const rows = filteredLogs.map((l) => [
      escapeCsv(l.timestamp),
      escapeCsv(l.actorName),
      escapeCsv(l.actorEmail),
      escapeCsv(l.action),
      escapeCsv(l.target),
      escapeCsv(l.details),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
    ].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sketch_audit_log_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1440px] mx-auto text-[#172033]">
      {/* Full-Bleed Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        kicker="SKETCHHUB WORKSPACE / AUDIT & RECORDS"
        title="Audit Trails & Records"
        showAccentDash={false}
        description="Comprehensive record of administrative operations, capacity overrides, manual attendance validations, and certificate batches."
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
          <Button
            variant="default"
            size="sm"
            onClick={handleExportAuditCsv}
            className="w-full sm:w-auto justify-center rounded-xl bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold gap-2 h-10 px-4 shadow-none"
          >
            <Download className="h-4 w-4 text-[#FFFDF7]" />
            <span>Export Audit CSV</span>
          </Button>
        }
      />

      {/* Individual Bordered Filter Pills & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 -mx-1 px-1">
          {filterTabs.map((tab) => (
            <MemphisFilterPill
              key={tab.id}
              active={activeTab === tab.id}
              count={tab.count}
              onClick={() => setActiveTab(tab.id)}
              className="shrink-0 whitespace-nowrap"
            >
              {tab.label}
            </MemphisFilterPill>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475]" />
          <input
            type="text"
            placeholder="Search audit trail by actor or action..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8]"
          />
        </div>
      </div>

      {/* Flat Bordered Audit Container (Mobile Card Feed + Desktop Table) */}
      <div className="overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] shadow-none">
        {/* Mobile Activity Card Feed (sm:hidden) */}
        <div className="sm:hidden divide-y divide-[#E8E1D1]">
          {filteredLogs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Shield}
                title="No audit entries found"
                description={
                  searchQuery || activeTab !== "all"
                    ? "No audit records match your search or filter criteria."
                    : "No administrative activity recorded yet."
                }
                actionLabel={
                  searchQuery || activeTab !== "all"
                    ? "Reset Filter"
                    : undefined
                }
                onAction={() => {
                  setSearchQuery("");
                  setActiveTab("all");
                }}
              />
            </div>
          ) : (
            filteredLogs.map((log, idx) => {
              const avatarTones = [
                "bg-[#FEF08A] text-[#172033]",
                "bg-[#DBEAFE] text-[#172033]",
                "bg-[#FECDD3] text-[#172033]",
                "bg-[#EDE9FE] text-[#172033]",
              ];
              const act = (log.action || "").toUpperCase();
              const actionPill = act.includes("CHECK_IN")
                ? "bg-[#DCFCE7] text-[#166534]"
                : act.includes("CERT") || act.includes("WINNER")
                  ? "bg-[#FEF08A] text-[#713F12]"
                  : act.includes("REVOKE") ||
                      act.includes("CANCEL") ||
                      act.includes("DELETE") ||
                      act.includes("ASSIGN")
                    ? "bg-[#EDE9FE] text-[#4C1D95]"
                    : "bg-[#DBEAFE] text-[#1E40AF]";

              return (
                <div
                  key={`mob-${log.id}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedLog(log)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedLog(log);
                    }
                  }}
                  className="p-4 space-y-2.5 bg-[#FFFDF7] active:bg-[#FFF9EF] transition-colors cursor-pointer"
                >
                  {/* Top Row: Admin Avatar + Name & Human-Readable Date/Time */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                          avatarTones[idx % avatarTones.length]
                        }`}
                      >
                        {log.actorName.slice(0, 2).toUpperCase()}
                      </div>
                      <span className="font-bold text-xs text-[#172033] truncate">
                        {log.actorName}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#5C6475] tabular-nums shrink-0">
                      {formatAuditTimestamp(log.timestamp)}
                    </span>
                  </div>

                  {/* Middle Row: Pastel Action Pill + Target Entity */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${actionPill}`}
                    >
                      {log.action}
                    </span>
                    <span className="font-mono text-[11.5px] font-bold text-[#172033] truncate max-w-full">
                      {log.target}
                    </span>
                  </div>

                  {/* Bottom Row: Compact Payload Preview */}
                  {log.details && (
                    <div className="rounded-lg bg-[#FAF4E6]/70 border border-[#E8E1D1]/80 px-2.5 py-2">
                      <p className="text-[11px] font-mono text-[#5C6475] line-clamp-2 leading-relaxed break-words">
                        {log.details}
                      </p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (hidden sm:block) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs text-[#172033]">
            <thead className="border-b border-[#E8E1D1] bg-[#FAF4E6]/80 text-[11px] font-extrabold text-[#172033]">
              <tr>
                <th className="py-3.5 pl-4 pr-3 whitespace-nowrap">Timestamp</th>
                <th className="px-3 py-3.5 whitespace-nowrap">Administrator</th>
                <th className="px-3 py-3.5 whitespace-nowrap">Action</th>
                <th className="px-3 py-3.5 whitespace-nowrap">Target Entity</th>
                <th className="px-3 py-3.5">Audit Payload / Notes</th>
                <th className="py-3.5 pl-2 pr-4 w-10 text-right whitespace-nowrap">
                  <span className="sr-only">Inspect</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1D1]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8">
                    <EmptyState
                      icon={Shield}
                      title="No audit entries found"
                      description={
                        searchQuery || activeTab !== "all"
                          ? "No audit records match your search or filter criteria."
                          : "No administrative activity recorded yet."
                      }
                      actionLabel={
                        searchQuery || activeTab !== "all"
                          ? "Reset Filter"
                          : undefined
                      }
                      onAction={() => {
                        setSearchQuery("");
                        setActiveTab("all");
                      }}
                    />
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => {
                  const avatarTones = [
                    "bg-[#FEF08A] text-[#172033]",
                    "bg-[#DBEAFE] text-[#172033]",
                    "bg-[#FECDD3] text-[#172033]",
                    "bg-[#EDE9FE] text-[#172033]",
                  ];
                  const act = (log.action || "").toUpperCase();
                  const actionPill = act.includes("CHECK_IN")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : act.includes("CERT") || act.includes("WINNER")
                      ? "bg-[#FEF08A] text-[#713F12]"
                      : act.includes("REVOKE") ||
                          act.includes("CANCEL") ||
                          act.includes("DELETE") ||
                          act.includes("ASSIGN")
                        ? "bg-[#EDE9FE] text-[#4C1D95]"
                        : "bg-[#DBEAFE] text-[#1E40AF]";

                  return (
                    <tr
                      key={log.id}
                      tabIndex={0}
                      role="row"
                      onClick={() => setSelectedLog(log)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedLog(log);
                        }
                      }}
                      className="hover:bg-[#FFF9EF] text-[#172033] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:bg-[#FFF9EF]"
                    >
                      <td className="py-3.5 pl-4 pr-3 text-[#172033]/85 font-mono text-[11.5px] tabular-nums whitespace-nowrap" title={log.timestamp}>
                        {formatAuditTimestamp(log.timestamp)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                              avatarTones[idx % avatarTones.length]
                            }`}
                          >
                            {log.actorName.slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-bold text-[12.5px] text-[#172033]">
                            {log.actorName}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[10.5px] font-extrabold tracking-wide ${actionPill}`}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-[12px] font-semibold text-[#172033] max-w-[180px] truncate" title={log.target}>
                        {log.target}
                      </td>
                      <td
                        className="px-3 py-3.5 text-[11.5px] font-mono text-[#5C6475] max-w-[240px] truncate"
                        title={log.details}
                      >
                        {log.details}
                      </td>
                      <td className="py-3.5 pl-2 pr-4 text-right text-[#5C6475]">
                        <MoreHorizontal className="h-4 w-4 inline-block" />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SlideOver Drawer for Log Details */}
      <SlideOver
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Details"
        subtitle={selectedLog?.action}
        widthClass="max-w-md"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 space-y-2.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6475] font-medium">Action:</span>
                <span className="font-extrabold text-[#172033] text-right">
                  {selectedLog.action}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6475] font-medium">Actor:</span>
                <span className="font-bold text-[#172033] text-right">
                  {selectedLog.actorName} ({selectedLog.actorEmail})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6475] font-medium">Target:</span>
                <span className="font-mono font-bold text-[#172033] text-right break-all">
                  {selectedLog.target}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6475] font-medium">Timestamp:</span>
                <span className="font-mono text-[#5C6475] text-right" title={selectedLog.timestamp}>
                  {formatAuditTimestamp(selectedLog.timestamp)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                Audit Description &amp; Notes
              </span>
              <p className="text-xs font-mono text-[#172033] leading-relaxed pt-1 break-all">
                {selectedLog.details}
              </p>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
