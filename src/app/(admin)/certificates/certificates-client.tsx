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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import { SlideOver } from "@/components/ui/slide-over";
import { EmptyState } from "@/components/feedback/feedback-states";
import { MOCK_CERTIFICATES, MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { CertificateRecord, EventItem, Participant } from "@/types";
import { formatDate } from "@/lib/utils";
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
}

export default function CertificatesClient({
  initialCertificates,
  initialEvents,
  initialParticipants,
  isPreview,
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
        if (el.id === "cert-subtitle" || el.text?.toUpperCase().includes("OUTSTANDING") || el.text?.toUpperCase().includes("ATTENDING")) {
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

  // Download a server-generated PDF for an issued certificate.
  const handleDownloadCertPdf = async (cert: CertificateRecord) => {
    setFeedbackMessage(null);

    try {
      const response = await fetch(
        `/api/certificates/${encodeURIComponent(cert.id)}/pdf`,
        {
          method: "GET",
          credentials: "same-origin",
        }
      );

      if (!response.ok) {
        throw new Error(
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
          typeof window !== "undefined" && !window.location.origin.includes("localhost")
            ? window.location.origin
            : (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes("localhost")
                ? process.env.NEXT_PUBLIC_APP_URL
                : "https://sketchhub-liard.vercel.app"),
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

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1400px] mx-auto text-[#17191C]">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#17191C] dark:text-[#F1F3F5]">
              Certificates
            </h1>
            {isPreview && (
              <Badge
                variant="outline"
                className="text-[10px] uppercase font-semibold bg-[#F6F7F8] border-[#E5E7E9] text-[#858B93]"
              >
                Preview
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs sm:text-sm text-[#667085] dark:text-[#9CA3AF]">
            Issue participation and winner certificates with attached verification PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            disabled={isIssuingWinners || eligibleWinners.length === 0}
            className="rounded-full gap-2 text-xs sm:text-sm font-semibold h-9 sm:h-10 px-4 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100/80 disabled:opacity-50"
            onClick={handleIssueWinnerCertificates}
            title="Tag winners in Participants or Teams first to issue gold Winner PDF certificates"
          >
            <Trophy className="h-4 w-4 text-amber-600" />
            <span>
              {isIssuingWinners
                ? "Issuing Winners..."
                : `Issue Winner Certs (${eligibleWinners.length})`}
            </span>
          </Button>
          <Button
            variant="default"
            className="rounded-full gap-2 text-xs sm:text-sm font-semibold shadow-sm h-9 sm:h-10 px-4 sm:px-5 bg-[#17191C] text-white hover:bg-[#25292F]"
            onClick={() => setIsBatchModalOpen(true)}
          >
            <Send className="h-4 w-4" />
            <span>Issue Participation ({eligibleAttendees.length})</span>
          </Button>
        </div>
      </div>

      {/* Module Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E5E7EA] dark:border-[#30353A] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("registry")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeTab === "registry"
              ? "bg-[#17191C] text-white dark:bg-white dark:text-[#17191C] shadow-xs"
              : "text-[#656B73] dark:text-[#8A9098] hover:text-[#17191C] dark:hover:text-white"
          }`}
        >
          <Award className="h-4 w-4" />
          <span>Issued Registry ({certificates.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("studio")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
            activeTab === "studio"
              ? "bg-[#17191C] text-white dark:bg-white dark:text-[#17191C] shadow-xs"
              : "text-[#656B73] dark:text-[#8A9098] hover:text-[#17191C] dark:hover:text-white"
          }`}
        >
          <Sparkles className="h-4 w-4" />
          <span>Certificate Template Studio</span>
        </button>
      </div>

      {/* Action Feedback Banner */}
      {feedbackMessage && (
        <div className="rounded-xl border border-[#E5E7E9] bg-[#F6F7F8] text-[#34383D] p-4 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#777E86]" />
            <span className="font-medium">{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            className="text-[11px] text-[#858B93] hover:text-[#34383D] underline ml-3"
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sketch-card-hero rounded-xl border border-[#E5E7E9] bg-white p-5 select-none cursor-default shadow-xs text-[#34383D]">
          <span className="text-xs font-medium text-[#858B93]">Total Verified &amp; Issued</span>
          <div className="text-3xl font-bold text-[#34383D] mt-2 tabular-nums">
            {certificates.length}
          </div>
          <span className="text-[11px] text-[#858B93] mt-1 block">
            {isPreview ? "Recorded in local preview ledger" : "Verified in production database"}
          </span>
        </div>
        <div className="rounded-xl border border-[#E5E7E9] bg-white text-[#34383D] p-5 shadow-xs transition-colors hover:border-[#D9DCE0] select-none cursor-default">
          <span className="text-xs font-medium text-[#858B93]">Awaiting Issuance</span>
          <div className="text-3xl font-bold text-[#34383D] mt-2 tabular-nums">
            {eligibleAttendees.length}
          </div>
          <span className="text-[11px] text-[#858B93] mt-1 block">
            Checked-in attendees
          </span>
        </div>
        <div className="rounded-xl border border-[#E5E7E9] bg-white text-[#34383D] p-5 shadow-xs transition-colors hover:border-[#D9DCE0] select-none cursor-default">
          <span className="text-xs font-medium text-[#858B93]">Delivery Reliability</span>
          <div className="text-3xl font-bold text-[#34383D] mt-2 tabular-nums">100%</div>
          <span className="text-[11px] text-[#858B93] mt-1 block">
            {isPreview ? "Client Preview Simulation" : "Transactional email outbox"}
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#E5E7E9] bg-white p-3.5 shadow-xs">
        <div className="w-full sm:w-80">
          <CustomSelect
            options={eventOptions}
            value={selectedEventId}
            onChange={setSelectedEventId}
            className="text-xs"
          />
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#777E86]" />
          <input
            type="text"
            placeholder="Search by recipient or certificate ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-9 w-full rounded-lg border border-[#E5E7E9] bg-[#F6F7F8] pl-9 pr-4 text-xs text-[#34383D] placeholder:text-[#A4A9AF] transition-colors focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#858B93] focus:border-[#858B93]"
          />
        </div>
      </div>

      {/* Table of Issued Certificates */}
      <div className="overflow-hidden rounded-xl border border-[#E5E7E9] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E5E7E9] px-6 py-4 bg-[#F6F7F8]">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#858B93]">
            Issued Certificate Records ({filteredCerts.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7E9] bg-white text-[11px] font-semibold text-[#858B93]">
              <tr>
                <th className="py-3.5 pl-6 pr-4">Recipient</th>
                <th className="px-4 py-3.5">Certificate ID</th>
                <th className="px-4 py-3.5">Event</th>
                <th className="px-4 py-3.5">Issued Date</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right pr-6">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7E9]">
              {filteredCerts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8">
                    <EmptyState
                      icon={Award}
                      title="No certificates found"
                      description={
                        searchQuery || selectedEventId !== "all"
                          ? "No certificate records match your filter or search criteria."
                          : "No certificates have been issued yet. Click 'Issue Eligible Batch' to generate credentials for checked-in attendees."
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
                filteredCerts.map((cert) => (
                  <tr
                    key={cert.id}
                    onClick={() => setSelectedCert(cert)}
                    className="group cursor-pointer hover:bg-[#F8F9FA] transition-colors"
                  >
                    <td className="py-3.5 pl-6 pr-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-[#34383D] group-hover:underline">
                          {cert.recipientName}
                        </span>
                        <span className="text-[11px] text-[#858B93]">{cert.recipientEmail}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-[#858B93]">
                      {cert.certificateNumber}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#34383D]">
                      {cert.eventTitle}
                    </td>
                    <td className="px-4 py-3.5 text-[#858B93]">
                      {formatDate(cert.issuedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      {cert.certificateType === "winner" ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                          <Trophy className="h-3 w-3 text-amber-600" />
                          {cert.awardTitle || "Winner"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#34383D] bg-[#E3E5E8] border border-[#E5E7E9] px-2.5 py-0.5 rounded-md">
                          <CheckCircle2 className="h-3 w-3 text-[#777E86]" />
                          Participation
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right pr-6">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCert(cert);
                          }}
                          className="h-7 rounded-lg border-[#E5E7E9] px-2.5 text-[11px] font-medium text-[#34383D] hover:bg-[#F6F7F8] gap-1"
                        >
                          <Eye className="h-3 w-3 text-[#777E86]" />
                          <span>Preview</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadCertSvg(cert);
                          }}
                          title="Download personalized SVG vector matching template design"
                          className="h-7 rounded-lg border-[#E5E7E9] px-2 text-[11px] font-medium text-[#34383D] hover:bg-[#F6F7F8] gap-1"
                        >
                          <Download className="h-3 w-3 text-[#777E86]" />
                          <span>SVG</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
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
            <div className="relative w-full h-[275px] rounded-xl border border-[#E5E7E9] dark:border-[#2C313A] bg-[#0B0E13] overflow-hidden flex items-center justify-center">
              <div
                className="shrink-0"
                style={{ transform: "scale(0.49)", transformOrigin: "center center" }}
              >
                <UnifiedCertificateCard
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
