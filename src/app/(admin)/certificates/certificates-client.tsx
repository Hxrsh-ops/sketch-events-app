"use client";

import { useState, useEffect } from "react";
import {
  Send,
  CheckCircle2,
  Award,
  Download,
  QrCode,
  ShieldCheck,
  Eye,
  Search,
  Users,
  Check,
  Sparkles,
  Trophy,
  RefreshCw,
  FileText,
  Layers,
  Copy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { SlideOver } from "@/components/ui/slide-over";
import {
  MemphisHeroBanner,
  MemphisCard,
  MemphisFilterPill,
  KpiMetricCard,
} from "@/components/theme/memphis-ui";
import { EmptyState } from "@/components/feedback/feedback-states";
import { MOCK_CERTIFICATES, MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { CertificateRecord, EventItem, Participant } from "@/types";
import { formatDate } from "@/lib/utils";
import { getAppEnv } from "@/lib/env";
import { batchIssueCertificatesAction } from "@/app/actions/certificate-actions";
import { issueWinnerCertificatesAction } from "@/app/actions/winner-actions";
import { getStoredCertificates } from "@/lib/registration-store";
import { CertificateStudio } from "@/components/certificate/certificate-studio";
import { UnifiedCertificateCard } from "@/components/certificate/unified-certificate-card";
import { DEFAULT_CERTIFICATE_DESIGN, CertificateDesignData } from "@/types/certificate-template";
import { generateCertificateSvg } from "@/lib/certificate/certificate-renderer";
import {
  getActiveCertificateDesign,
  getWinnerCertificateDesign,
  subscribeToActiveCertificateDesign,
} from "@/lib/certificate/certificate-store";

interface CertificatesClientProps {
  initialCertificates: CertificateRecord[];
  initialEvents: EventItem[];
  initialParticipants: Participant[];
  isPreview: boolean;
  initialError?: string | null;
}

export default function CertificatesClient({
  initialCertificates,
  initialEvents,
  initialParticipants,
  isPreview,
  initialError,
}: CertificatesClientProps) {
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    initialCertificates.length > 0 ? initialCertificates : (isPreview ? MOCK_CERTIFICATES : [])
  );
  const [events] = useState<EventItem[]>(
    initialEvents.length > 0 ? initialEvents : (isPreview ? MOCK_EVENTS : [])
  );
  const [participants] = useState<Participant[]>(
    initialParticipants.length > 0 ? initialParticipants : (isPreview ? MOCK_PARTICIPANTS : [])
  );
  const [selectedCert, setSelectedCert] = useState<CertificateRecord | null>(null);
  const [selectedEventId, setSelectedEventId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isIssuing, setIsIssuing] = useState(false);
  const [isIssuingWinners, setIsIssuingWinners] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"registry" | "studio">("registry");
  const [certDesign, setCertDesign] = useState<CertificateDesignData>(() => getActiveCertificateDesign());

  // Listen to active template updates across components and tabs
  useEffect(() => {
    setCertDesign(getActiveCertificateDesign());
    const unsubscribe = subscribeToActiveCertificateDesign((updated) => {
      setCertDesign(updated);
    });
    return unsubscribe;
  }, []);

  // Eligible participants for batch issuance (checked in attendees without participation certificates, scoped to selected event)
  const issuedParticipationKeys = new Set(
    certificates
      .filter((c) => (c.certificateType || "participation") === "participation")
      .map((c) => `${c.eventId}::${c.recipientEmail.toLowerCase()}`)
  );
  const eligibleAttendees = participants.filter(
    (p) =>
      (selectedEventId === "all" || p.eventId === selectedEventId) &&
      p.attendanceStatus === "checked_in" &&
      !issuedParticipationKeys.has(`${p.eventId}::${p.email.toLowerCase()}`)
  );

  // Eligible awarded winners (must be checked-in) without a Winner certificate yet
  const issuedWinnerKeys = new Set(
    certificates
      .filter((c) => c.certificateType === "winner")
      .map((c) => `${c.eventId}::${c.recipientEmail.toLowerCase()}`)
  );
  const eligibleWinners = participants.filter(
    (p) =>
      (selectedEventId === "all" || p.eventId === selectedEventId) &&
      p.attendanceStatus === "checked_in" &&
      Boolean(p.awardTier) &&
      p.status !== "cancelled" &&
      !issuedWinnerKeys.has(`${p.eventId}::${p.email.toLowerCase()}`)
  );

  // Resolve the right template (Winner vs Participation) and inject award title for Winner certs
  const getDesignForCertificate = (cert: CertificateRecord): CertificateDesignData => {
    if (cert.certificateType !== "winner") return certDesign;
    const baseWinner = getWinnerCertificateDesign();
    const awardLine = cert.awardTitle
      ? `${cert.awardTitle.toUpperCase()} — IN RECOGNITION OF OUTSTANDING PERFORMANCE`
      : "IN RECOGNITION OF OUTSTANDING PERFORMANCE";
    return {
      ...baseWinner,
      elements: baseWinner.elements.map((el) => {
        if (
          el.id === "cert-for-label" ||
          el.id === "cert-subtitle" ||
          el.text?.toUpperCase().includes("OUTSTANDING") ||
          el.text?.toUpperCase().includes("ATTENDANCE") ||
          el.text?.toUpperCase().includes("ATTENDING")
        ) {
          return { ...el, text: awardLine };
        }
        return el;
      }),
    };
  };

  const handleIssueWinnerCertificates = async () => {
    setIsIssuingWinners(true);
    setFeedbackMessage(null);
    const res = await issueWinnerCertificatesAction({
      eventId: selectedEventId === "all" ? undefined : selectedEventId,
    });
    setIsIssuingWinners(false);
    if (!res.success) {
      setFeedbackMessage(res.message || "Failed to issue winner certificates.");
      return;
    }
    if (res.data && res.data.certificates.length > 0) {
      setCertificates((prev) => [...res.data.certificates, ...prev]);
    }
    setFeedbackMessage(res.message || "Winner certificates processed.");
  };

  // Batch issue action via authoritative Server Action
  const handleBatchIssue = async (targetEventId: string) => {
    setIsIssuing(true);
    setFeedbackMessage(null);

    const res = await batchIssueCertificatesAction({
      eventId: targetEventId === "all" ? undefined : targetEventId,
    });

    setIsIssuing(false);
    setIsBatchModalOpen(false);

    if (!res.success) {
      setFeedbackMessage(res.message || "Failed to issue certificates.");
      return;
    }

    if (res.data && res.data.certificates.length > 0) {
      setCertificates((prev) => [...res.data.certificates, ...prev]);
      setFeedbackMessage(
        `Generated ${res.data.issuedCount} verified digital certificates and enqueued outbox delivery.`
      );
    } else {
      setFeedbackMessage(res.message || "No eligible attendees required certificates.");
    }
  };

  // Download a server-generated PDF for an issued certificate using the configured studio design.
  const handleDownloadCertPdf = async (cert: CertificateRecord) => {
    setFeedbackMessage(null);

    try {
      const response = await fetch(
        `/api/certificates/${encodeURIComponent(cert.id)}/pdf`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ design: getDesignForCertificate(cert) }),
        }
      );

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        throw new Error(
          errPayload?.error ||
            `Certificate PDF generation failed (${response.status} ${response.statusText})`
        );
      }

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `certificate-${cert.certificateNumber}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.URL.revokeObjectURL(objectUrl);
    } catch (err: any) {
      setFeedbackMessage(
        err?.message || "Failed to download certificate PDF. Please retry."
      );
    }
  };

  // Download personalized SVG vector matching the template studio configuration
  const handleDownloadCertSvg = async (cert: CertificateRecord) => {
    try {
      const svg = await generateCertificateSvg({
        design: getDesignForCertificate(cert),
        certificate: {
          recipientName: cert.recipientName,
          eventTitle: cert.eventTitle,
          certificateNumber: cert.certificateNumber,
          issuedAt: cert.issuedAt,
        },
        verificationBaseUrl:
          typeof window !== "undefined" && window.location.origin
            ? window.location.origin
            : getAppEnv().appUrl,
      });

      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `certificate-${cert.certificateNumber}.svg`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.URL.revokeObjectURL(objectUrl);
    } catch {
      setFeedbackMessage("Failed to generate personalized certificate SVG.");
    }
  };

  // Event dropdown options
  const eventOptions = [
    { value: "all", label: "All Events Combined" },
    ...events.map((e) => ({ value: e.id, label: e.title })),
  ];

  // Filtered certificates list
  const filteredCerts = certificates.filter((c) => {
    const matchesEvent = selectedEventId === "all" || c.eventId === selectedEventId;
    const matchesSearch =
      c.recipientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.recipientEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.certificateNumber.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesEvent && matchesSearch;
  });

  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);

  const handleCopyCertNumber = (certNumber: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(certNumber).catch(() => {});
      setCopiedCertId(certNumber);
      setTimeout(() => setCopiedCertId(null), 1500);
    }
  };

  return (
    <div className="flex flex-col space-y-5 pb-12 text-[#172033]">
      {/* Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        title="Certificates"
        description="Issue participation and winner certificates with attached verification PDFs."
        className="[&>div>div:first-child>p]:hidden sm:[&>div>div:first-child>p]:block"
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
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <Button
              variant="outline"
              disabled={isIssuingWinners || eligibleWinners.length === 0}
              className="w-full sm:w-auto justify-center rounded-full gap-2 text-xs sm:text-sm font-bold h-10 px-4 border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] disabled:opacity-100 disabled:bg-[#FFFDF7] disabled:text-[#8C93A3] disabled:border-[#DDD6C5] shadow-none"
              onClick={handleIssueWinnerCertificates}
              title="Tag winners in Participants or Teams first to issue gold Winner PDF certificates"
            >
              <Trophy
                className={`h-4 w-4 ${
                  isIssuingWinners || eligibleWinners.length === 0
                    ? "text-[#8C93A3]"
                    : "text-[#172033]"
                }`}
              />
              <span>
                {isIssuingWinners
                  ? "Issuing Winners..."
                  : `Issue Winner Certs (${eligibleWinners.length})`}
              </span>
            </Button>
            <Button
              variant="default"
              className="w-full sm:w-auto justify-center rounded-full gap-2 text-xs sm:text-sm font-bold shadow-none h-10 px-5 bg-[#172033] text-[#FFFDF7] hover:bg-[#222E46]"
              onClick={() => setIsBatchModalOpen(true)}
            >
              <Send className="h-4 w-4 text-[#FFFDF7]" />
              <span>Issue Participation ({eligibleAttendees.length})</span>
            </Button>
          </div>
        }
      />

      {initialError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {initialError}
        </div>
      )}

      {/* Module Navigation Tabs */}
      <div className="flex items-center gap-2.5 flex-nowrap overflow-x-auto pb-1 sm:pb-0 -mx-1 px-1">
        <MemphisFilterPill
          active={activeTab === "registry"}
          icon={<FileText className="h-4 w-4" />}
          onClick={() => setActiveTab("registry")}
          className="px-4 py-2 shrink-0 whitespace-nowrap"
        >
          Issued Registry ({certificates.length})
        </MemphisFilterPill>
        <MemphisFilterPill
          active={activeTab === "studio"}
          icon={<Layers className="h-4 w-4" />}
          onClick={() => setActiveTab("studio")}
          className="px-4 py-2 shrink-0 whitespace-nowrap"
        >
          Certificate Template Studio
        </MemphisFilterPill>
      </div>

      {/* Action Feedback Banner */}
      {feedbackMessage && (
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] p-4 text-xs flex items-center justify-between">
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

      {/* Studio View */}
      {activeTab === "studio" && (
        <CertificateStudio initialDesign={certDesign} onSave={setCertDesign} />
      )}

      {/* Registry View */}
      {activeTab === "registry" && (
        <>
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            <KpiMetricCard
              label="Verified & Issued"
              value={certificates.length}
              subtitle={isPreview ? "Preview ledger" : "Certificates with QR verification"}
              icon={Award}
              tone="lavender"
              corner="yellow"
            />
            <KpiMetricCard
              label="Awaiting Issuance"
              value={eligibleAttendees.length}
              subtitle="Checked-in attendees"
              icon={RefreshCw}
              tone="coral"
              corner="blue"
            />
            <KpiMetricCard
              label="Delivery Reliability"
              value="100%"
              subtitle={isPreview ? "Preview simulation" : "Transactional email outbox"}
              icon={CheckCircle2}
              tone="mint"
              corner="coral"
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:w-80">
              <CustomSelect
                options={eventOptions}
                value={selectedEventId}
                onChange={setSelectedEventId}
                className="text-xs bg-[#FFFDF7] border-[#DDD6C5] rounded-full font-bold text-[#172033]"
              />
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475]" />
              <input
                type="text"
                placeholder="Search by recipient or certificate ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-full border border-[#DDD6C5] bg-[#FFFDF7] pl-10 pr-4 text-xs font-medium text-[#172033] placeholder:text-[#8C93A3] transition-colors focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 focus:border-[#1769E8]"
              />
            </div>
          </div>

          {/* Table of Issued Certificates */}
          <MemphisCard padded={false}>
            <div className="flex items-center gap-2.5 px-4 sm:px-6 py-4 bg-[#FFFDF7]">
              <FileText className="h-4 w-4 text-[#172033] stroke-[2.2]" />
              <h2 className="text-xs font-black uppercase tracking-wider text-[#172033]">
                Issued Certificate Records ({filteredCerts.length})
              </h2>
            </div>

            {/* Mobile Card List (sm:hidden) */}
            <div className="sm:hidden divide-y divide-[#EFE9DA] border-t border-[#E8E1D1]">
              {filteredCerts.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Award}
                    title="No certificates found"
                    description={
                      searchQuery || selectedEventId !== "all"
                        ? "No certificate records match your filter or search criteria."
                        : "No certificates have been issued yet. Click 'Issue Participation' to generate credentials for checked-in attendees."
                    }
                    actionLabel={searchQuery || selectedEventId !== "all" ? "Reset Filters" : undefined}
                    onAction={() => {
                      setSearchQuery("");
                      setSelectedEventId("all");
                    }}
                  />
                </div>
              ) : (
                filteredCerts.map((cert, idx) => {
                  const avatarTones = [
                    "bg-[#FEE2E2] text-[#B91C1C]",
                    "bg-[#DBEAFE] text-[#1E40AF]",
                    "bg-[#FEF08A] text-[#854D0E]",
                    "bg-[#EDE9FE] text-[#5B21B6]",
                    "bg-[#DCFCE7] text-[#166534]",
                  ];
                  const tone = avatarTones[idx % avatarTones.length];
                  return (
                    <div
                      key={`mob-${cert.id}`}
                      onClick={() => setSelectedCert(cert)}
                      className="p-4 space-y-3 bg-[#FFFDF7] active:bg-[#FAF4E6]/60 transition-colors cursor-pointer"
                    >
                      {/* Top: Recipient Avatar + Name/Email + Status Pill */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${tone}`}>
                            {cert.recipientName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-[13px] text-[#172033] truncate">
                              {cert.recipientName}
                            </div>
                            <div className="text-[11px] text-[#5C6475] truncate">
                              {cert.recipientEmail}
                            </div>
                          </div>
                        </div>
                        {cert.certificateType === "winner" ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#854D0E] bg-[#FEF08A] px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap">
                            <Trophy className="h-3 w-3 text-[#854D0E] shrink-0" />
                            {cert.awardTitle || "Winner"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#5B21B6] bg-[#EDE9FE] px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap">
                            <Users className="h-3 w-3 text-[#5B21B6] shrink-0" />
                            Participation
                          </span>
                        )}
                      </div>

                      {/* Middle: Certificate ID Badge & Event Name */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF4E6]/70 border border-[#E8E1D1] px-3 py-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[#172033] truncate">
                            {cert.eventTitle}
                          </div>
                          <div className="text-[10.5px] text-[#5C6475] mt-0.5">
                            Issued {formatDate(cert.issuedAt)}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFFDF7] border border-[#DDD6C5] px-2 py-1 shrink-0">
                          <span className="font-mono text-[10.5px] font-bold text-[#172033]">
                            {cert.certificateNumber}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyCertNumber(cert.certificateNumber);
                            }}
                            title="Copy Certificate ID"
                            className="inline-flex h-5 w-5 items-center justify-center rounded text-[#5C6475] hover:text-[#172033]"
                          >
                            {copiedCertId === cert.certificateNumber ? (
                              <Check className="h-3 w-3 text-[#22A06B]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Bottom: Full-Touch Action Buttons */}
                      <div className="grid grid-cols-3 gap-2 pt-0.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCert(cert);
                          }}
                          className="h-9 w-full justify-center rounded-full border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 shadow-none"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#172033]" />
                          <span>Preview</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadCertPdf(cert);
                          }}
                          className="h-9 w-full justify-center rounded-full border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 shadow-none"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#172033]" />
                          <span>PDF</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadCertSvg(cert);
                          }}
                          className="h-9 w-full justify-center rounded-full border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 shadow-none"
                        >
                          <Download className="h-3.5 w-3.5 text-[#172033]" />
                          <span>SVG</span>
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table (hidden sm:block) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-y border-[#E8E1D1] bg-[#FAF4E6] text-[11px] font-bold text-[#5C6475]">
                  <tr>
                    <th className="py-3 pl-4 pr-3">Recipient</th>
                    <th className="px-3 py-3 whitespace-nowrap">Certificate ID</th>
                    <th className="px-3 py-3">Event</th>
                    <th className="px-3 py-3 whitespace-nowrap">Issued Date</th>
                    <th className="px-3 py-3 whitespace-nowrap">Status</th>
                    <th className="px-3 py-3 text-right pr-4 whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]">
                  {filteredCerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8">
                        <EmptyState
                          icon={Award}
                          title="No certificates found"
                          description={
                            searchQuery || selectedEventId !== "all"
                              ? "No certificate records match your filter or search criteria."
                              : "No certificates have been issued yet. Click 'Issue Participation' to generate credentials for checked-in attendees."
                          }
                          actionLabel={searchQuery || selectedEventId !== "all" ? "Reset Filters" : undefined}
                          onAction={() => {
                            setSearchQuery("");
                            setSelectedEventId("all");
                          }}
                        />
                      </td>
                    </tr>
                  ) : (
                    filteredCerts.map((cert, idx) => {
                      const avatarTones = [
                        "bg-[#FEE2E2] text-[#B91C1C]",
                        "bg-[#DBEAFE] text-[#1E40AF]",
                        "bg-[#FEF08A] text-[#854D0E]",
                        "bg-[#EDE9FE] text-[#5B21B6]",
                        "bg-[#DCFCE7] text-[#166534]",
                      ];
                      const tone = avatarTones[idx % avatarTones.length];
                      return (
                        <tr
                          key={cert.id}
                          onClick={() => setSelectedCert(cert)}
                          className="group cursor-pointer hover:bg-[#FAF4E6]/50 transition-colors"
                        >
                          <td className="py-3.5 pl-4 pr-3 max-w-[200px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${tone}`}>
                                {cert.recipientName.charAt(0).toUpperCase()}
                              </div>
                              <div className="flex flex-col min-w-0">
                                <span className="font-bold text-[#172033] group-hover:underline truncate">
                                  {cert.recipientName}
                                </span>
                                <span className="text-[11px] text-[#5C6475] truncate">
                                  {cert.recipientEmail}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-[#172033]">
                                {cert.certificateNumber}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyCertNumber(cert.certificateNumber);
                                }}
                                title="Copy Certificate ID"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#E8E1D1] bg-[#FFFDF7] text-[#5C6475] hover:text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                              >
                                {copiedCertId === cert.certificateNumber ? (
                                  <Check className="h-3 w-3 text-[#22A06B]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3.5 font-bold text-[#172033] max-w-[180px] truncate" title={cert.eventTitle}>
                            {cert.eventTitle}
                          </td>
                          <td className="px-3 py-3.5 text-[#5C6475] font-medium whitespace-nowrap">
                            {formatDate(cert.issuedAt)}
                          </td>
                          <td className="px-3 py-3.5 whitespace-nowrap">
                            {cert.certificateType === "winner" ? (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#854D0E] bg-[#FEF08A] px-2.5 py-1 rounded-full whitespace-nowrap">
                                <Trophy className="h-3 w-3 text-[#854D0E] shrink-0" />
                                {cert.awardTitle || "Winner"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5B21B6] bg-[#EDE9FE] px-2.5 py-1 rounded-full whitespace-nowrap">
                                <Users className="h-3 w-3 text-[#5B21B6] shrink-0" />
                                Participation
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3.5 text-right pr-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedCert(cert);
                                }}
                                className="h-8 rounded-full border-[#DDD6C5] bg-[#FFFDF7] px-3 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 whitespace-nowrap shadow-none"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#172033]" />
                                <span>Preview</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadCertPdf(cert);
                                }}
                                title="Download official certificate PDF"
                                className="h-8 rounded-full border-[#DDD6C5] bg-[#FFFDF7] px-3 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 whitespace-nowrap shadow-none"
                              >
                                <FileText className="h-3.5 w-3.5 text-[#172033]" />
                                <span>PDF</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadCertSvg(cert);
                                }}
                                title="Download personalized SVG vector matching template design"
                                className="h-8 rounded-full border-[#DDD6C5] bg-[#FFFDF7] px-3 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] gap-1 whitespace-nowrap shadow-none"
                              >
                                <Download className="h-3.5 w-3.5 text-[#172033]" />
                                <span>SVG</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </MemphisCard>
        </>
      )}

      {/* Certificate Live Canvas Preview SlideOver */}
      <SlideOver
        isOpen={Boolean(selectedCert)}
        onClose={() => setSelectedCert(null)}
        title={
          selectedCert?.certificateType === "winner"
            ? "Winner Certificate"
            : "Participation Certificate"
        }
        subtitle={selectedCert?.certificateNumber}
        widthClass="max-w-lg"
      >
        {selectedCert && (
          <div className="space-y-5">
            {/* Compact Aspect-Fitted Certificate Preview */}
            <div className="relative w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-2 overflow-hidden flex items-center justify-center">
              <UnifiedCertificateCard
                responsive={true}
                design={getDesignForCertificate(selectedCert)}
                certificate={{
                  recipientName: selectedCert.recipientName,
                  eventTitle: selectedCert.eventTitle,
                  certificateNumber: selectedCert.certificateNumber,
                  issuedAt: selectedCert.issuedAt,
                }}
                interactive={false}
              />
            </div>

            {/* Clean Credential Metadata */}
            <div className="rounded-xl border border-[#E5E7E9] dark:border-[#2C313A] bg-[#F9FAFB] dark:bg-[#15181C] p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#667085] dark:text-[#9CA3AF]">Recipient</span>
                <span className="font-semibold text-[#17191C] dark:text-[#F3F4F6] text-right">
                  {selectedCert.recipientName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#667085] dark:text-[#9CA3AF]">Event</span>
                <span className="font-semibold text-[#17191C] dark:text-[#F3F4F6] text-right">
                  {selectedCert.eventTitle}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#667085] dark:text-[#9CA3AF]">Award / Type</span>
                {selectedCert.certificateType === "winner" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                    <Trophy className="h-3 w-3" />
                    {selectedCert.awardTitle || "Winner"}
                  </span>
                ) : (
                  <span className="font-medium text-[#34383D] dark:text-[#D0D5DD]">
                    Participation
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="w-full rounded-lg text-xs font-semibold gap-1.5 h-10 shadow-xs border-[#E5E7E9]"
                onClick={() => handleDownloadCertSvg(selectedCert)}
              >
                <Download className="h-4 w-4 text-[#777E86]" />
                <span>Download SVG Vector</span>
              </Button>
              <Button
                variant="charcoal"
                className="w-full rounded-lg text-xs font-semibold gap-1.5 h-10 shadow-xs bg-[#17191C] text-white hover:bg-[#25292F]"
                onClick={() => handleDownloadCertPdf(selectedCert)}
              >
                <Download className="h-4 w-4 text-white" />
                <span>Download PDF</span>
              </Button>
            </div>
          </div>
        )}
      </SlideOver>

      {/* Batch Issuance Modal SlideOver */}
      <SlideOver
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        title="Batch Certificate Dispatch"
        subtitle="Issue credentials to verified attendees"
        widthClass="max-w-md"
      >
        <div className="space-y-5 text-xs">
          <p className="text-[#858B93] leading-relaxed">
            Generate verified certificates for all attendees who were checked in at the attendance desk.
          </p>

          <div className="rounded-xl border border-[#E5E7E9] bg-[#F6F7F8] p-4 space-y-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#858B93]">
              Issuance Preview
            </span>
            <div className="flex justify-between font-medium">
              <span className="text-[#858B93]">Target Scope:</span>
              <span className="text-[#34383D] font-semibold">
                {selectedEventId === "all"
                  ? "All Events Combined"
                  : events.find((e) => e.id === selectedEventId)?.title || "Selected Event"}
              </span>
            </div>
            <div className="flex justify-between font-medium">
              <span className="text-[#858B93]">Eligible Checked-In Attendees:</span>
              <strong className="text-[#34383D]">{eligibleAttendees.length}</strong>
            </div>
            <div className="flex justify-between font-medium">
              <span className="text-[#858B93]">Delivery Format:</span>
              <span className="text-[#858B93]">Official PDF Attachment + Verification QR</span>
            </div>
          </div>

          <Button
            variant="charcoal"
            className="w-full rounded-lg text-xs font-semibold h-10 bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] hover:bg-[#D9DCE0]"
            onClick={() => handleBatchIssue(selectedEventId)}
          >
            Confirm &amp; Issue {eligibleAttendees.length} Certificates
          </Button>
        </div>
      </SlideOver>
    </div>
  );
}
