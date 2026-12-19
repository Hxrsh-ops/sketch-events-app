"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import Lenis from "lenis";
import {
  Calendar,
  MapPin,
  Users,
  Mail,
  ArrowRight,
  ShieldCheck,
  Download,
  Clock,
  Phone,
  Layers,
  ArrowLeft,
  Check,
  Lock,
  MessageCircle,
  AlertCircle,
  Ticket,
  Sparkles,
  Gift,
  Award,
  ExternalLink,
} from "lucide-react";
import { MOCK_ROUNDS } from "@/lib/mock-data";
import { formatDate } from "@/lib/utils";
import {
  DynamicFormRenderer,
  isFieldVisible,
} from "@/components/forms/dynamic-form-renderer";
import {
  STANDARD_INDIVIDUAL_TEMPLATE,
  HACKATHON_TEAM_TEMPLATE,
  SRMIST_RAMAPURAM_DEPARTMENTS,
} from "@/lib/form-templates";
import { saveSubmission, getAllParticipants } from "@/lib/registration-store";
import { registerForEventAction } from "@/app/actions/registration-actions";
import {
  generateUnifiedTicketSvg,
  DEFAULT_UNIFIED_TICKET_DESIGN,
} from "@/lib/ticket/ticket-renderer";
import {
  EventItem,
  RegistrationFormSchema,
  RegistrationSubmission,
  TeamMemberSubmission,
  Round,
} from "@/types";
import { toast, ToastContainer } from "@/components/ui/notification-toast";
import {
  saveRegistrationDraft,
  getRegistrationDraft,
  clearRegistrationDraft,
} from "@/lib/registration-draft";
import { UnifiedTicketCard } from "@/components/ticket/unified-ticket-card";
import {
  MemphisBrandStarburst,
  MemphisCornerAccent,
} from "@/components/theme/memphis-ui";
import {
  SmilingSun,
  RetroRainbowPill,
} from "@/components/public/retro-elements";
import styles from "./ambient-bg.module.css";

interface PublicEventClientProps {
  event: EventItem;
  hasCommunityLink?: boolean;
  rounds?: Round[];
  isPreview?: boolean;
  bgOverlayOpacity?: number;
  customTicketDesign?: any;
}

export default function PublicEventClient({
  event,
  hasCommunityLink = false,
  rounds,
  isPreview = false,
  bgOverlayOpacity,
  customTicketDesign,
}: PublicEventClientProps) {
  const hasPrivateCommunityGroup = Boolean(
    hasCommunityLink || event.communityLink?.trim()
  );
  const coverImageUrl = (event.heroImage || event.posterUrl || "").trim();
  const polaroidImageUrl = (event.heroCardConfig?.polaroidUrl || "").trim();
  const displayPosterUrl = polaroidImageUrl || coverImageUrl;
  const focalPoint = event.heroImageFocalPoint || event.focalPoint || "center";
  const [bgImageFailed, setBgImageFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const hasCoverImage = Boolean(coverImageUrl && !bgImageFailed);
  const hasPosterImage = Boolean(displayPosterUrl && !posterFailed);

  const eventRounds =
    rounds && rounds.length > 0
      ? rounds
      : isPreview && event.hasRounds
      ? MOCK_ROUNDS.filter((r) => r.eventId === event.id)
      : [];

  // Active form schema for this event
  const formSchema: RegistrationFormSchema = useMemo(() => {
    const baseSchema =
      event.registrationForm && event.registrationForm.sections?.length > 0
        ? event.registrationForm
        : event.hasTeams
        ? HACKATHON_TEAM_TEMPLATE
        : STANDARD_INDIVIDUAL_TEMPLATE;

    const hasTeamNameField =
      !event.hasTeams ||
      baseSchema.sections.some((sec) =>
        sec.fields.some(
          (f) =>
            f.id.toLowerCase().includes("team_name") ||
            f.label.toLowerCase().includes("team name")
        )
      );

    const schemaWithTeam = hasTeamNameField
      ? baseSchema
      : {
          ...baseSchema,
          sections: [
            {
              id: "auto_team_identity",
              title: "Team Identity",
              description:
                event.minTeamSize === 1
                  ? "Enter your team name (or your solo/alias name if participating individually)."
                  : "Enter your team name for roster grouping and pass generation.",
              fields: [
                {
                  id: "team_name",
                  type: "text" as const,
                  label: "Team Name",
                  placeholder:
                    event.minTeamSize === 1
                      ? "e.g., Team Apex or Solo"
                      : "e.g., Team Apex",
                  required: true,
                },
              ],
            },
            ...baseSchema.sections,
          ],
        };

    // Preserve organizer-customized department options; only fallback to defaults when empty.
    // Also clean legacy academic year labels like "(Freshman)" if stored in older schemas.
    return {
      ...schemaWithTeam,
      sections: schemaWithTeam.sections.map((sec) => ({
        ...sec,
        fields: sec.fields.map((f) => {
          const isDept =
            f.type === "select" &&
            (f.id.toLowerCase().includes("dept") ||
              f.id.toLowerCase().includes("department") ||
              f.label.toLowerCase().includes("department"));

          if (isDept && (!f.options || f.options.length === 0)) {
            return {
              ...f,
              options: SRMIST_RAMAPURAM_DEPARTMENTS,
            };
          }

          if (
            f.type === "select" &&
            (f.id.toLowerCase().includes("year") ||
              f.label.toLowerCase().includes("academic year")) &&
            f.options &&
            f.options.length > 0
          ) {
            return {
              ...f,
              options: f.options.map((opt) => ({
                ...opt,
                label: opt.label.replace(/\s*\((Freshman|Sophomore|Junior|Senior)\)\s*/gi, "").trim(),
              })),
            };
          }

          return f;
        }),
      })),
    };
  }, [event]);

  // Registration journey state: "form" | "review" | "confirmed"
  const [journeyStep, setJourneyStep] = useState<"form" | "review" | "confirmed">("form");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [duplicateRecord, setDuplicateRecord] = useState<any | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [draftRestored, setDraftRestored] = useState(false);

  const schemaHasExplicitTeamMemberFields = useMemo(() => {
    return formSchema.sections.some((sec) =>
      sec.fields.some((f) => /^(team_)?member_?1_name$/i.test(f.id))
    );
  }, [formSchema]);

  const minExtraMembers = event.hasTeams ? Math.max(1, (event.minTeamSize || 2) - 1) : 0;
  const maxExtraMembers = event.hasTeams
    ? Math.max(minExtraMembers, Math.min(6, (event.maxTeamSize || 4) - 1))
    : 0;
  const [extraMemberCount, setExtraMemberCount] = useState<number>(minExtraMembers);
  const needsDynamicTeamRoster = Boolean(event.hasTeams && !schemaHasExplicitTeamMemberFields && maxExtraMembers > 0);

  // Restore saved registration draft from localStorage
  useEffect(() => {
    if (journeyStep === "form" && Object.keys(formValues).length === 0) {
      const savedDraft =
        getRegistrationDraft(event.id) ||
        (event.slug ? getRegistrationDraft(event.slug) : null);
      if (savedDraft && Object.keys(savedDraft).length > 0) {
        setFormValues(savedDraft);
        setDraftRestored(true);
      }
    }
  }, [event.id, event.slug, journeyStep]);

  // Generated Registration Result
  const [registrationResult, setRegistrationResult] = useState<{
    registrationId: string;
    qrCredentialId: string;
    registeredAt: string;
    attendeeName: string;
    email: string;
    teamName?: string;
    ticketNumber?: string;
    liveTicketUrl?: string;
    communityLink?: string;
    isExisting?: boolean;
    isMockPreview?: boolean;
  } | null>(null);
  const unlockedCommunityLink =
    registrationResult?.communityLink || event.communityLink || "";
  const [confirmationQrDataUrl, setConfirmationQrDataUrl] = useState<string | null>(null);

  // Generate real scannable QR Code Data URL on confirmation
  useEffect(() => {
    if (journeyStep === "confirmed" && registrationResult) {
      const qrPayload =
        registrationResult.qrCredentialId ||
        registrationResult.ticketNumber ||
        registrationResult.registrationId;

      QRCode.toDataURL(qrPayload, {
        width: 320,
        margin: 2,
        color: {
          dark: "#17191C",
          light: "#FFFFFF",
        },
      })
        .then((url) => setConfirmationQrDataUrl(url))
        .catch((err) => {
          console.error("Failed to generate confirmed ticket QR data URL:", err);
        });
    }
  }, [journeyStep, registrationResult]);

  // Smooth scrolling
  useEffect(() => {
    let lenis: Lenis | null = null;
    let rafId: number;

    try {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        prevent: (node) =>
          Boolean(node.closest?.("[data-lenis-prevent]")) ||
          Boolean(node.closest?.("[role='listbox']")),
      });

      const raf = (time: number) => {
        lenis?.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    } catch {
      // Ignore if Lenis is unavailable in SSR/test
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      lenis?.destroy();
    };
  }, []);

  const handleFieldChange = (fieldId: string, value: unknown) => {
    setFormValues((prev) => {
      const next = {
        ...prev,
        [fieldId]: value,
      };
      saveRegistrationDraft(event.id, next, event.slug);
      return next;
    });

    if (errors[fieldId]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  const extractAttendeeMetadata = () => {
    let teamName: string | undefined = undefined;
    if (formValues["team_name"]) {
      teamName = String(formValues["team_name"]);
    } else {
      for (const sec of formSchema.sections) {
        for (const f of sec.fields) {
          if (
            (f.id.toLowerCase().includes("team_name") ||
              f.label.toLowerCase().includes("team name")) &&
            formValues[f.id]
          ) {
            teamName = String(formValues[f.id]);
            break;
          }
        }
        if (teamName) break;
      }
    }

    let attendeeName = "";
    const nameKeys = ["leader_name", "captain_name", "fullName", "full_name", "name"];
    for (const k of nameKeys) {
      if (formValues[k] && String(formValues[k]).trim()) {
        attendeeName = String(formValues[k]).trim();
        break;
      }
    }
    if (!attendeeName) {
      for (const sec of formSchema.sections) {
        for (const f of sec.fields) {
          if (
            f.type === "text" &&
            f.label.toLowerCase().includes("name") &&
            !f.label.toLowerCase().includes("team") &&
            formValues[f.id]
          ) {
            attendeeName = String(formValues[f.id]).trim();
            break;
          }
        }
        if (attendeeName) break;
      }
    }
    if (!attendeeName) {
      attendeeName = "Participant";
    }

    let email = "";
    const emailKeys = ["leader_email", "captain_email", "email", "srm_email"];
    for (const k of emailKeys) {
      if (formValues[k] && String(formValues[k]).trim()) {
        email = String(formValues[k]).trim();
        break;
      }
    }
    if (!email) {
      for (const sec of formSchema.sections) {
        for (const f of sec.fields) {
          if (f.type === "email" && formValues[f.id]) {
            email = String(formValues[f.id]).trim();
            break;
          }
        }
        if (email) break;
      }
    }
    if (!email) {
      email = "participant@sketch.events";
    }

    return { attendeeName, email, teamName };
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    formSchema.sections.forEach((section) => {
      section.fields.forEach((field) => {
        if (!isFieldVisible(field, formValues)) {
          return;
        }

        if (field.type === "info") {
          return;
        }

        const val = formValues[field.id];
        const isBlank =
          val === undefined ||
          val === null ||
          val === "" ||
          (Array.isArray(val) && val.length === 0);

        if (field.required && isBlank) {
          newErrors[field.id] = `${field.label} is required.`;
          return;
        }

        if (!isBlank) {
          const strVal = String(val).trim();

          if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal)) {
            newErrors[field.id] = "Please enter a valid email address.";
            return;
          }

          if (field.type === "phone") {
            const digits = strVal.replace(/\D/g, "");
            if (digits.length !== 10) {
              newErrors[field.id] = "Mobile number must be exactly 10 digits.";
              return;
            }
          }

          if (field.type === "select" && strVal.toLowerCase() === "other") {
            const customVal = String(formValues[`${field.id}_custom`] || "").trim();
            if (!customVal) {
              newErrors[`${field.id}_custom`] = "Please enter your department name.";
              return;
            }
          }

          if (
            field.type === "url" &&
            !/^(https?:\/\/|www\.)[^\s/$.?#].[^\s]*$/i.test(strVal)
          ) {
            newErrors[field.id] = "Please enter a valid URL (e.g. https://...).";
            return;
          }

          if (field.type === "number") {
            const num = Number(strVal);
            if (isNaN(num)) {
              newErrors[field.id] = "Please enter a valid numeric value.";
              return;
            }
            if (field.validation?.min !== undefined && num < field.validation.min) {
              newErrors[field.id] = `Minimum value is ${field.validation.min}.`;
              return;
            }
            if (field.validation?.max !== undefined && num > field.validation.max) {
              newErrors[field.id] = `Maximum value is ${field.validation.max}.`;
              return;
            }
          }
        }
      });
    });

    if (needsDynamicTeamRoster) {
      for (let i = 1; i <= extraMemberCount; i++) {
        const mName = String(formValues[`member_${i}_name`] || "").trim();
        const mEmail = String(formValues[`member_${i}_email`] || "").trim();
        const isRequiredMember = i <= minExtraMembers;
        if (isRequiredMember || mName || mEmail) {
          if (!mName) {
            newErrors[`member_${i}_name`] = `Member ${i + 1} full name is required.`;
          }
          if (!mEmail) {
            newErrors[`member_${i}_email`] = `Member ${i + 1} email address is required.`;
          } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mEmail)) {
            newErrors[`member_${i}_email`] = `Please enter a valid email for Member ${i + 1}.`;
          }
        }
      }
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length === 0) {
      setSubmissionError(null);
      setJourneyStep("review");
      window.scrollTo({ top: 350, behavior: "smooth" });
    } else {
      const firstErrorMessage = Object.values(newErrors)[0];
      toast.error(firstErrorMessage, "Validation Error");
      const firstErrorId = Object.keys(newErrors)[0];
      const elem = document.getElementById(firstErrorId);
      if (elem) {
        elem.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  };

  const handleFinalSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setSubmissionError(null);

    const { attendeeName, email, teamName } = extractAttendeeMetadata();

    const teamMembers: TeamMemberSubmission[] = [];
    for (let i = 1; i <= 6; i++) {
      const mName =
        (formValues[`member_${i}_name`] as string) ||
        (formValues[`team_member_${i}_name`] as string) ||
        (formValues[`member${i}_name`] as string);
      const mEmail =
        (formValues[`member_${i}_email`] as string) ||
        (formValues[`team_member_${i}_email`] as string) ||
        (formValues[`member${i}_email`] as string);
      const mDept =
        (formValues[`member_${i}_dept`] as string) ||
        (formValues[`member_${i}_department`] as string);
      const mPhone = formValues[`member_${i}_phone`] as string;

      if (mName && mName.trim()) {
        teamMembers.push({
          name: mName.trim(),
          email: mEmail ? mEmail.trim() : `member${i}@${email.split("@")[1] || "sketch.events"}`,
          role: `Team Member #${i}`,
          department: mDept,
          phone: mPhone,
        });
      }
    }

    const rawDept = (formValues["department"] as string) || (formValues["leader_department"] as string);
    const resolvedDept =
      String(rawDept || "").toLowerCase() === "other"
        ? (formValues["department_custom"] as string) || (formValues["leader_department_custom"] as string) || "Other"
        : rawDept;

    if (isPreview) {
      setTimeout(() => {
        const normalizedEmail = email.trim().toLowerCase();
        const existingParticipant = !event.allowSharedEmail
          ? getAllParticipants(event.id).find(
              (p) =>
                p.status !== "cancelled" &&
                p.email.trim().toLowerCase() === normalizedEmail
            )
          : undefined;

        if (existingParticipant) {
          setDuplicateRecord({
            registrationId: existingParticipant.registrationId,
            qrCredentialId: existingParticipant.qrCredentialId,
            registeredAt: existingParticipant.registeredAt,
            attendeeName: existingParticipant.name,
            email: existingParticipant.email,
            teamName: existingParticipant.teamName,
            ticketNumber:
              existingParticipant.ticketNumber || existingParticipant.registrationId,
            liveTicketUrl: `/tickets/PREVIEW-TKT-${encodeURIComponent(existingParticipant.registrationId)}`,
          });
          const msg = `This email address (${existingParticipant.email}) is already registered for this event. Duplicate submissions are not accepted.`;
          setSubmissionError(msg);
          toast.error(msg, "Already Registered");
          setIsSubmitting(false);
          return;
        }

        const generatedRegId = `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
        const generatedCredHash = `qr_cred_${Math.random().toString(36).substring(2, 10)}`;
        const generatedTicketNumber = `TKT-2026-${generatedRegId.slice(-4)}`;
        const previewLiveTicketUrl = `/tickets/PREVIEW-TKT-${encodeURIComponent(generatedRegId)}`;

        const submissionRecord: RegistrationSubmission = {
          id: `sub-${Date.now().toString(36)}`,
          registrationId: generatedRegId,
          eventId: event.id,
          eventTitle: event.title,
          submittedAt: new Date().toISOString(),
          mode: event.hasTeams || teamName ? "team" : "individual",
          status: "registered",
          attendeeName,
          email,
          phone: (formValues["phone"] as string) || (formValues["leader_phone"] as string) || undefined,
          department: resolvedDept || undefined,
          year: (formValues["year"] as string) || (formValues["academic_year"] as string) || undefined,
          teamName: event.hasTeams || teamName ? teamName : undefined,
          teamMembers: teamMembers.length > 0 ? teamMembers : undefined,
          answers: { ...formValues },
          schemaVersion: formSchema.version || 1,
          qrCredentialId: generatedCredHash,
          attendanceStatus: "not_checked_in",
        };

        saveSubmission(submissionRecord);
        setDuplicateRecord(null);
        clearRegistrationDraft(event.id, event.slug);
        toast.success("Registration confirmed! Your ticket pass is ready.", "Success");

        setRegistrationResult({
          registrationId: generatedRegId,
          qrCredentialId: generatedCredHash,
          registeredAt: submissionRecord.submittedAt,
          attendeeName,
          email,
          teamName: event.hasTeams || teamName ? teamName : undefined,
          ticketNumber: generatedTicketNumber,
          liveTicketUrl: previewLiveTicketUrl,
          isMockPreview: true,
        });

        setIsSubmitting(false);
        setJourneyStep("confirmed");
        window.scrollTo({ top: 350, behavior: "smooth" });
      }, 500);
    } else {
      try {
        const result = await registerForEventAction({
          eventId: event.id,
          slug: event.slug,
          mode: event.hasTeams || teamName ? "team" : "individual",
          attendeeName,
          email,
          phone: (formValues["phone"] as string) || (formValues["leader_phone"] as string) || undefined,
          department: resolvedDept || undefined,
          year: (formValues["year"] as string) || (formValues["academic_year"] as string) || undefined,
          teamName: event.hasTeams || teamName ? teamName : undefined,
          teamMembers: teamMembers.map((m) => ({
            name: m.name,
            email: m.email,
            phone: m.phone,
            department: m.department,
            role: m.role,
          })),
          customAnswers: { ...formValues },
        });

        if (!result.success) {
          if (result.error === "ALREADY_REGISTERED" && result.data) {
            setDuplicateRecord(result.data);
            const msg = `This email address (${result.data.email}) is already registered for this event. Duplicate submissions are not accepted.`;
            setSubmissionError(msg);
            toast.error(msg, "Already Registered");
            setIsSubmitting(false);
            return;
          }

          setDuplicateRecord(null);
          const msg = result.message || "Registration could not be completed.";
          setSubmissionError(msg);
          toast.error(msg, "Registration Error");
          setIsSubmitting(false);
          return;
        }

        setDuplicateRecord(null);
        clearRegistrationDraft(event.id, event.slug);
        toast.success("Registration confirmed! Your ticket pass is ready.", "Success");

        setRegistrationResult({
          registrationId: result.data.registrationId,
          qrCredentialId: result.data.qrCredentialId,
          registeredAt: result.data.registeredAt,
          attendeeName: result.data.attendeeName,
          email: result.data.email,
          teamName: result.data.teamName,
          ticketNumber: result.data.ticketNumber,
          liveTicketUrl: result.data.liveTicketUrl,
          communityLink: result.data.communityLink,
          isExisting: false,
          isMockPreview: false,
        });

        setIsSubmitting(false);
        setJourneyStep("confirmed");
        window.scrollTo({ top: 350, behavior: "smooth" });
      } catch {
        const networkMsg = "Network or server connection error. Please try again.";
        setSubmissionError(networkMsg);
        toast.error(networkMsg, "Error");
        setIsSubmitting(false);
      }
    }
  };

  // Download SVG Pass preserving custom Ticket Studio design when available
  const handleDownloadPassSvg = async () => {
    if (!registrationResult) return;

    try {
      const ticketNum = registrationResult.ticketNumber || registrationResult.registrationId;
      const svgPass = await generateUnifiedTicketSvg({
        design: customTicketDesign || DEFAULT_UNIFIED_TICKET_DESIGN,
        event: {
          title: event.title,
          category: event.category,
          venue: event.venue,
          venueMode: event.venueMode,
          startDate: event.startDate,
          organizerName: "SKETCH",
        },
        attendee: {
          name: registrationResult.attendeeName,
          ticketNumber: ticketNum,
          teamName: registrationResult.teamName,
        },
        qrPayload:
          registrationResult.qrCredentialId ||
          ticketNum,
      });

      const blob = new Blob([svgPass], { type: "image/svg+xml;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ticketNum}_pass.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to download unified ticket pass SVG:", err);
    }
  };

  const isDeadlinePassed = new Date(event.endDate || event.startDate).getTime() < Date.now();
  const isRegistrationClosed =
    event.registrationState === "closed" ||
    event.lifecycle === "completed" ||
    isDeadlinePassed;
  const isRegistrationFull =
    event.capacity > 0 && event.registeredCount >= event.capacity;
  const isRegistrationUpcoming =
    event.registrationState === "upcoming" || event.lifecycle === "draft";
  const isRegistrationOpen =
    !isRegistrationClosed && !isRegistrationFull && !isRegistrationUpcoming;

  const registrationStatusBadge = isRegistrationFull ? (
    <span className="rounded-full bg-[#17191C] text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      Sold Out
    </span>
  ) : isDeadlinePassed ? (
    <span className="rounded-full bg-[#34383D] text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      Deadline Passed
    </span>
  ) : isRegistrationClosed ? (
    <span className="rounded-full bg-[#656B73] text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      Closed
    </span>
  ) : isRegistrationUpcoming ? (
    <span className="rounded-full bg-[#E5E7EA] text-[#17191C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      Opening Soon
    </span>
  ) : (
    <span className="rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
      Open
    </span>
  );

  const isPetalPopMemphis =
    event.heroCardConfig?.themeVariant === "petal_pop_memphis";
  const isRetroFlowfest =
    event.heroCardConfig?.themeVariant === "retro_flowfest";

  if (isRetroFlowfest) {
    const validPerks = (event.heroCardConfig?.perks || []).filter(
      (p) => p && p.title && p.title.trim().length > 0
    );
    const validSponsors = (event.heroCardConfig?.sponsors || []).filter(
      (s) => s && s.name && s.name.trim().length > 0
    );
    const showMascot = event.heroCardConfig?.showMascot !== false;

    return (
      <div className="min-h-screen bg-[#FFF8EE] text-[#121212] selection:bg-[#FFD166] selection:text-[#121212] overflow-x-hidden">
        <ToastContainer />

        {/* Retro FlowFest Top Strip & Hero Showcase */}
        <header className="relative border-b-2 border-[#121212] bg-[#FFF8EE]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
            {/* Retro Brand Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {showMascot && (
                  <SmilingSun className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" spin={true} interactive={true} />
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-peachy text-base sm:text-lg font-black tracking-tight text-[#121212] leading-none">
                      SketchHUB
                    </span>
                    <RetroRainbowPill className="h-2.5 w-14" />
                  </div>
                  <span className="block font-quicksand text-[10px] font-black uppercase tracking-[0.14em] text-[#121212]/70 mt-1">
                    {event.heroCardConfig?.kicker || "CAMPUS CREATORS & INNOVATORS EXPERIENCE"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#FFD166] border-2 border-[#121212] shadow-[2px_2px_0_0_#121212] px-3 py-1 font-quicksand text-[11px] font-black text-[#121212]">
                  {event.category}
                </span>
                <span className="rounded-full bg-[#2EC4B6] border-2 border-[#121212] shadow-[2px_2px_0_0_#121212] px-3 py-1 font-quicksand text-[11px] font-black text-[#121212]">
                  {event.hasTeams ? "Team Format" : "Individual"}
                </span>
                {registrationStatusBadge}
              </div>
            </div>

            {/* Neo-Brutalist Retro Hero Box */}
            <div
              className="relative overflow-hidden rounded-3xl border-2 border-[#121212] p-5 sm:p-8 lg:p-10 shadow-[4px_4px_0_0_#121212]"
              style={{
                backgroundColor: event.heroCardConfig?.bgColor || "#FFFDF7",
                backgroundImage: event.heroCardConfig?.bgImageUrl
                  ? `url(${event.heroCardConfig.bgImageUrl})`
                  : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              {event.heroCardConfig?.bgImageUrl && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[#FFFDF7]/80 pointer-events-none"
                />
              )}

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                <div className="lg:col-span-7 space-y-4">
                  {/* Speech Bubble + Mascot Pill */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-2xl bg-[#FF6B35] text-white border-2 border-[#121212] shadow-[3px_3px_0_0_#121212] px-3.5 py-1.5 font-quicksand text-xs font-black">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {event.heroCardConfig?.bubbleText ||
                          `${formatDate(event.startDate)} • ${event.venue}`}
                      </span>
                    </span>
                  </div>

                  <h1 className="font-peachy text-3xl sm:text-5xl font-black tracking-tight text-[#121212] leading-[1.06]">
                    {event.title}
                  </h1>

                  <p className="font-quicksand text-sm sm:text-base font-bold text-[#121212]/80 leading-relaxed max-w-2xl">
                    {event.shortDescription || event.description}
                  </p>

                  {/* Primary CTA Row */}
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    {isRegistrationOpen ? (
                      <a
                        href="#register"
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#FF6B35] hover:bg-[#E85A24] border-2 border-[#121212] shadow-[4px_4px_0_0_#121212] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none px-7 py-2.5 font-quicksand text-sm font-black text-white transition-all"
                      >
                        <span>{event.heroCardConfig?.buttonText || "Get Pass Now"}</span>
                        <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                      </a>
                    ) : (
                      <span className="inline-flex min-h-[46px] items-center gap-2 rounded-full border-2 border-[#121212] bg-[#FFD166] shadow-[3px_3px_0_0_#121212] px-5 py-2.5 font-quicksand text-xs font-black text-[#121212]">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {isRegistrationFull
                            ? "Capacity Full"
                            : isRegistrationClosed
                            ? "Registration Closed"
                            : "Opening Soon"}
                        </span>
                      </span>
                    )}

                    {hasPrivateCommunityGroup && (
                      <span className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border-2 border-[#121212] bg-[#2EC4B6]/25 px-4 py-1.5 font-quicksand text-[11px] font-black text-[#121212]">
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>Private WhatsApp Group Unlocked After Registration</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Tilted Polaroid Showcase */}
                <div className="lg:col-span-5 flex justify-center lg:justify-end">
                  <div className="w-full max-w-[340px] rounded-2xl border-2 border-[#121212] bg-white p-2.5 shadow-[4px_4px_0_0_#121212] sm:rotate-2 transition-transform hover:rotate-0">
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border-2 border-[#121212] bg-[#FFD166]/35">
                      {hasPosterImage && displayPosterUrl ? (
                        <img
                          src={displayPosterUrl}
                          alt={event.title}
                          onError={() => setPosterFailed(true)}
                          style={{ objectPosition: focalPoint }}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center p-6 text-center bg-[#FFD166]">
                          <span className="font-peachy text-xl font-black text-[#121212] tracking-tight">
                            {event.title}
                          </span>
                        </div>
                      )}
                      {event.heroCardConfig?.photoBadge && (
                        <span className="absolute bottom-2.5 right-2.5 rounded-full bg-[#FFD166] text-[#121212] border-2 border-[#121212] shadow-[2px_2px_0_0_#121212] px-3 py-0.5 font-quicksand text-[10.5px] font-black">
                          {event.heroCardConfig.photoBadge}
                        </span>
                      )}
                    </div>
                    <div className="px-1.5 pt-2.5 pb-1 flex items-center justify-between gap-2">
                      <span className="font-quicksand text-xs font-black text-[#121212] truncate">
                        {event.heroCardConfig?.photoCaption || "SKETCH Official"}
                      </span>
                      <RetroRainbowPill className="h-2.5 w-14 shrink-0" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Retro FlowFest Main Content Stack */}
        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16 space-y-6">
          {/* 4 Neo-Brutalist Spec Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] p-4 shadow-[4px_4px_0_0_#121212] flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFD166] border-2 border-[#121212] text-[#121212] flex items-center justify-center shrink-0">
                <Calendar className="h-4.5 w-4.5 stroke-[2.25]" />
              </div>
              <div className="min-w-0">
                <div className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/65">
                  Date &amp; Timing
                </div>
                <div className="font-quicksand text-xs font-black text-[#121212] mt-0.5 break-words">
                  {formatDate(event.startDate)}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] p-4 shadow-[4px_4px_0_0_#121212] flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B35] border-2 border-[#121212] text-white flex items-center justify-center shrink-0">
                <MapPin className="h-4.5 w-4.5 stroke-[2.25]" />
              </div>
              <div className="min-w-0">
                <div className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/65">
                  Venue &amp; Mode
                </div>
                <div className="font-quicksand text-xs font-black text-[#121212] mt-0.5 break-words">
                  {event.venue} ({event.venueMode})
                </div>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] p-4 shadow-[4px_4px_0_0_#121212] flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#2EC4B6] border-2 border-[#121212] text-[#121212] flex items-center justify-center shrink-0">
                <Clock className="h-4.5 w-4.5 stroke-[2.25]" />
              </div>
              <div className="min-w-0">
                <div className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/65">
                  Registration Closes
                </div>
                <div className="font-quicksand text-xs font-black text-[#121212] mt-0.5 break-words">
                  {formatDate(event.endDate || event.startDate)}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] p-4 shadow-[4px_4px_0_0_#121212] flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFD166] border-2 border-[#121212] text-[#121212] flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5 stroke-[2.25]" />
              </div>
              <div className="min-w-0">
                <div className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/65">
                  Format &amp; Fee
                </div>
                <div className="font-quicksand text-xs font-black text-[#121212] mt-0.5 break-words">
                  {event.hasTeams
                    ? `Team (${event.minTeamSize || 2}-${event.maxTeamSize || 4}) • Free`
                    : "Individual • Free"}
                </div>
              </div>
            </div>
          </section>

          {/* Optional Participant Perks Showcase */}
          {validPerks.length > 0 && (
            <section className="rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] p-5 sm:p-7 shadow-[4px_4px_0_0_#121212] space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFD166] border-2 border-[#121212] text-[#121212]">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="font-quicksand text-[10px] font-black uppercase tracking-widest text-[#FF6B35]">
                      Included With Your Pass
                    </span>
                    <h2 className="font-peachy text-lg sm:text-xl font-black text-[#121212] tracking-tight">
                      Participant Perks &amp; Benefits
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-[#FFD166] border-2 border-[#121212] px-3 py-1 font-quicksand text-[11px] font-black text-[#121212]">
                  {validPerks.length} {validPerks.length === 1 ? "Perk" : "Perks"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validPerks.map((perk, idx) => (
                  <div
                    key={`rf-perk-${idx}`}
                    className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 shadow-[3px_3px_0_0_#121212] space-y-2"
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD166] border border-[#121212] text-[#121212] px-2.5 py-0.5 font-quicksand text-[10px] font-black uppercase tracking-wider">
                      <Sparkles className="h-2.5 w-2.5" />
                      {perk.badge?.trim() || "PERK"}
                    </span>
                    <h3 className="font-quicksand text-sm font-black text-[#121212] leading-snug">
                      {perk.title}
                    </h3>
                    {perk.description && perk.description.trim() && (
                      <p className="font-quicksand text-xs font-bold text-[#121212]/70 leading-relaxed">
                        {perk.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Optional Sponsors Showcase */}
          {validSponsors.length > 0 && (
            <section className="rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] p-5 sm:p-7 shadow-[4px_4px_0_0_#121212] space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2EC4B6] border-2 border-[#121212] text-[#121212]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <span className="font-quicksand text-[10px] font-black uppercase tracking-widest text-[#121212]/65">
                    Backed &amp; Powered By
                  </span>
                  <h2 className="font-peachy text-lg sm:text-xl font-black text-[#121212] tracking-tight">
                    Official Sponsors &amp; Partners
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validSponsors.map((sp, idx) => {
                  const initials = sp.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || "")
                    .join("");
                  const hasWebsite = Boolean(
                    sp.website && /^https?:\/\//i.test(sp.website.trim())
                  );
                  const inner = (
                    <div className="flex items-center gap-3.5 rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 shadow-[3px_3px_0_0_#121212] transition-transform hover:-translate-y-0.5 h-full">
                      {sp.logoUrl && sp.logoUrl.trim() ? (
                        <div className="h-12 w-12 rounded-xl bg-white border-2 border-[#121212] p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={sp.logoUrl.trim()}
                            alt={sp.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-[#FF6B35] border-2 border-[#121212] text-white font-black text-sm flex items-center justify-center shrink-0 tracking-wider">
                          {initials || "SP"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {sp.tier && sp.tier.trim() && (
                          <span className="inline-block font-quicksand text-[9.5px] font-black uppercase tracking-widest text-[#FF6B35]">
                            {sp.tier}
                          </span>
                        )}
                        <div className="font-quicksand text-sm font-black text-[#121212] truncate flex items-center gap-1.5">
                          <span className="truncate">{sp.name}</span>
                          {hasWebsite && (
                            <ExternalLink className="h-3 w-3 text-[#121212]/60 shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>
                  );

                  return hasWebsite ? (
                    <a
                      key={`rf-sp-${idx}`}
                      href={sp.website!.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div key={`rf-sp-${idx}`}>{inner}</div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Description, Rounds & Organizer Card */}
          <section className="rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] p-5 sm:p-8 shadow-[4px_4px_0_0_#121212] space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-peachy text-lg sm:text-xl font-black text-[#121212] tracking-tight">
                  About this Experience
                </h2>
                <RetroRainbowPill className="h-2.5 w-14 shrink-0" />
              </div>
              <p className="font-quicksand text-sm font-bold text-[#121212]/80 leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#121212] bg-[#FFD166]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/70">
                  Eligibility &amp; Admission
                </span>
                <p className="font-quicksand text-xs font-black text-[#121212]">
                  {event.hasTeams
                    ? `Open to eligible campus teams of ${event.minTeamSize || 2} to ${event.maxTeamSize || 4} participants.`
                    : "Open to all registered student creators, developers, and designers."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full bg-[#121212] text-white font-quicksand text-[11px] font-black">
                  Free Admission
                </span>
                <span className="px-3 py-1 rounded-full border-2 border-[#121212] bg-[#FFFDF7] font-quicksand text-xs font-black text-[#121212]">
                  Capacity: {event.capacity}
                </span>
              </div>
            </div>

            {eventRounds.length > 0 && (
              <div className="border-t-2 border-[#121212]/15 pt-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Layers className="h-4.5 w-4.5 text-[#121212]" />
                  <h3 className="font-peachy text-base font-black text-[#121212]">
                    Competition Stages &amp; Rounds
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {eventRounds.map((rnd) => (
                    <div
                      key={rnd.id}
                      className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 shadow-[3px_3px_0_0_#121212] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-quicksand text-[10px] font-black uppercase tracking-wider text-[#FF6B35]">
                          Stage {rnd.order}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full border border-[#121212] bg-[#2EC4B6]/30 font-quicksand text-[10px] font-black text-[#121212] capitalize">
                          {rnd.status.replace("_", " ")}
                        </span>
                      </div>
                      <h4 className="font-quicksand text-sm font-black text-[#121212]">
                        {rnd.name}
                      </h4>
                      <p className="font-quicksand text-xs font-bold text-[#121212]/70">
                        Venue: {rnd.venue}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="border-t-2 border-[#121212]/15 pt-6 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-[#121212]" />
                <h3 className="font-peachy text-base font-black text-[#121212]">
                  Organized by
                </h3>
              </div>
              <div className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-quicksand text-sm font-black text-[#121212]">
                    Sketch Campus Operations Team
                  </p>
                  <p className="font-quicksand text-xs font-bold text-[#121212]/70">
                    Official Host &amp; Event Management Group
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {event.contactEmail && (
                    <a
                      href={`mailto:${event.contactEmail}`}
                      className="inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border-2 border-[#121212] bg-[#FFFDF7] shadow-[2px_2px_0_0_#121212] font-quicksand text-xs font-black text-[#121212] hover:bg-[#FFD166]/40 transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{event.contactEmail}</span>
                    </a>
                  )}
                  {event.contactPhone && (
                    <a
                      href={`tel:${event.contactPhone}`}
                      className="inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border-2 border-[#121212] bg-[#FFFDF7] shadow-[2px_2px_0_0_#121212] font-quicksand text-xs font-black text-[#121212] hover:bg-[#FFD166]/40 transition-colors"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{event.contactPhone}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* RETRO FLOWFEST REGISTRATION SECTION */}
          <section
            id="register"
            className="rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] p-5 sm:p-8 shadow-[4px_4px_0_0_#121212]"
          >
            {!(journeyStep === "confirmed" && registrationResult) && isRegistrationClosed ? (
              <div className="py-8 text-center space-y-4 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF6B35] border-2 border-[#121212] text-white shadow-[3px_3px_0_0_#121212]">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-peachy text-xl font-black text-[#121212]">
                    Registration is Closed
                  </h2>
                  <p className="font-quicksand text-xs font-bold text-[#121212]/70 leading-relaxed">
                    Registrations for this experience are now officially closed. If you already hold a confirmed ticket pass, present your QR code at the desk on event day.
                  </p>
                </div>
                {event.contactEmail && (
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Inquiry for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-[#121212] bg-[#FFD166] shadow-[3px_3px_0_0_#121212] px-5 py-2.5 font-quicksand text-xs font-black text-[#121212] hover:bg-[#FF6B35] hover:text-white transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Contact Organizing Team</span>
                  </a>
                )}
              </div>
            ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationFull ? (
              <div className="py-8 text-center space-y-4 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFD166] border-2 border-[#121212] text-[#121212] shadow-[3px_3px_0_0_#121212]">
                  <Users className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-peachy text-xl font-black text-[#121212]">
                    Event Capacity Reached
                  </h2>
                  <p className="font-quicksand text-xs font-bold text-[#121212]/70 leading-relaxed">
                    All {event.capacity} seats for {event.title} have been reserved. Registration is currently full.
                  </p>
                </div>
                {event.contactEmail && (
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Waitlist Request for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-[#121212] bg-[#FFD166] shadow-[3px_3px_0_0_#121212] px-5 py-2.5 font-quicksand text-xs font-black text-[#121212] hover:bg-[#FF6B35] hover:text-white transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Request Waitlist Admission</span>
                  </a>
                )}
              </div>
            ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationUpcoming ? (
              <div className="py-8 text-center space-y-3 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2EC4B6] border-2 border-[#121212] text-[#121212] shadow-[3px_3px_0_0_#121212]">
                  <Clock className="h-5 w-5" />
                </div>
                <h2 className="font-peachy text-xl font-black text-[#121212]">
                  Registration Opening Soon
                </h2>
                <p className="font-quicksand text-xs font-bold text-[#121212]/70 leading-relaxed">
                  Official registration for {event.title} is scheduled to open shortly. Check back soon for updates.
                </p>
              </div>
            ) : journeyStep === "confirmed" && registrationResult ? (
              /* Retro FlowFest Confirmation & Digital Pass Screen */
              <div className="space-y-6">
                <div className="text-center space-y-2.5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2EC4B6] border-2 border-[#121212] shadow-[3px_3px_0_0_#121212] text-[#121212]">
                    <Check className="h-7 w-7 stroke-[3]" />
                  </div>
                  <h2 className="font-peachy text-2xl sm:text-3xl font-black text-[#121212]">
                    {Boolean(registrationResult.isMockPreview ?? isPreview)
                      ? "Preview Registration Recorded"
                      : "Registration Confirmed!"}
                  </h2>
                  <p className="font-quicksand text-xs font-bold text-[#121212]/75 max-w-md mx-auto leading-relaxed">
                    {Boolean(registrationResult.isMockPreview ?? isPreview)
                      ? "A simulated participant pass has been generated in Preview Mode for "
                      : "Your official participant event pass has been generated for "}
                    <strong className="text-[#121212]">{registrationResult.email}</strong>.
                  </p>
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFD166] border-2 border-[#121212] font-quicksand text-[11px] font-black text-[#121212]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {Boolean(registrationResult.isMockPreview ?? isPreview)
                        ? "Client Preview Credential"
                        : "Verified Admission Credential"}
                    </span>
                  </div>
                </div>

                {customTicketDesign ? (
                  <div className="max-w-2xl mx-auto flex justify-center py-2 px-1 overflow-x-auto">
                    <UnifiedTicketCard
                      responsive={true}
                      design={customTicketDesign}
                      event={{
                        title: event.title,
                        category: event.category,
                        venue: event.venue,
                        venueMode: event.venueMode,
                        startDate: event.startDate,
                        endDate: event.endDate,
                        organizerName: "SKETCH",
                      }}
                      attendee={{
                        name: registrationResult.attendeeName,
                        email: registrationResult.email,
                        ticketNumber:
                          registrationResult.ticketNumber ||
                          registrationResult.registrationId,
                        teamName: registrationResult.teamName || null,
                        ticketStatus: "active",
                        attendanceStatus: "not_checked_in",
                      }}
                      qr={{
                        type: "static",
                        qrDataUrl: confirmationQrDataUrl,
                        isLoading: !confirmationQrDataUrl,
                      }}
                    />
                  </div>
                ) : (
                  /* Neo-Brutalist Retro FlowFest Digital Pass */
                  <div className="max-w-md mx-auto overflow-hidden rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] shadow-[5px_5px_0_0_#121212] text-[#121212]">
                    <div className="bg-[#FF6B35] p-5 border-b-2 border-[#121212] text-white">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <RetroRainbowPill className="h-2.5 w-12" />
                          <span className="font-quicksand text-xs font-black tracking-[0.14em] uppercase">
                            FLOWFEST PASS
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-black text-[#121212] bg-[#FFD166] px-2.5 py-1 rounded-lg border-2 border-[#121212]">
                          {registrationResult.ticketNumber ||
                            registrationResult.registrationId}
                        </span>
                      </div>
                      <h3 className="mt-4 font-peachy text-xl font-black tracking-tight leading-snug">
                        {event.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-quicksand text-xs font-bold text-white/95">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDate(event.startDate)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {event.venue}
                        </span>
                      </div>
                    </div>

                    <div className="px-6 py-6 flex flex-col items-center justify-center bg-[#FFF8EE] border-b-2 border-dashed border-[#121212]">
                      <div className="p-3 rounded-2xl bg-white border-2 border-[#121212] shadow-[3px_3px_0_0_#121212]">
                        {confirmationQrDataUrl ? (
                          <img
                            src={confirmationQrDataUrl}
                            alt="Admission QR Code"
                            className="w-40 h-40 object-contain"
                          />
                        ) : (
                          <div className="w-40 h-40 flex items-center justify-center font-quicksand text-xs font-bold text-[#121212]/60">
                            Generating QR...
                          </div>
                        )}
                      </div>
                      <p className="mt-3 font-mono text-[10px] font-black text-[#121212]/70 uppercase tracking-widest">
                        Present at Check-in Desk
                      </p>
                    </div>

                    <div className="p-5 flex items-center justify-between gap-4 bg-[#FFFDF7]">
                      <div className="min-w-0">
                        <span className="block font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/60">
                          Holder
                        </span>
                        <span className="font-quicksand text-sm font-black text-[#121212] truncate block">
                          {registrationResult.attendeeName}
                        </span>
                      </div>
                      {registrationResult.teamName ? (
                        <div className="text-right min-w-0">
                          <span className="block font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/60">
                            Team
                          </span>
                          <span className="font-quicksand text-xs font-black text-[#FF6B35] truncate block">
                            {registrationResult.teamName}
                          </span>
                        </div>
                      ) : (
                        <div className="text-right">
                          <span className="block font-quicksand text-[10px] font-black uppercase tracking-wider text-[#121212]/60">
                            Status
                          </span>
                          <span className="font-quicksand text-xs font-black text-[#2EC4B6]">
                            Confirmed
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {unlockedCommunityLink && (
                  <div className="max-w-md mx-auto rounded-2xl border-2 border-[#121212] bg-[#2EC4B6]/25 p-5 shadow-[3px_3px_0_0_#121212] text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#121212] text-white px-3 py-0.5 font-quicksand text-[10px] font-black uppercase tracking-wider">
                      <MessageCircle className="h-3 w-3" />
                      <span>Participants-Only Group</span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-peachy text-base font-black text-[#121212]">
                        Join the Official Event WhatsApp Group
                      </h3>
                      <p className="font-quicksand text-xs font-bold text-[#121212]/75 leading-relaxed">
                        Receive live schedule announcements, room updates, and organizer alerts exclusively for confirmed attendees.
                      </p>
                    </div>
                    <a
                      href={unlockedCommunityLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#121212] hover:bg-[#2a2a2a] text-white px-6 py-2.5 font-quicksand text-xs font-black transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Join WhatsApp Group</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {Boolean(
                  event.allowSharedEmail ||
                    (event.registrationForm as any)?.allowSharedEmail
                ) && (
                  <div className="max-w-md mx-auto rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-5 text-center space-y-2.5">
                    <div className="flex items-center justify-center gap-2 font-quicksand text-xs font-black text-[#121212]">
                      <Users className="h-4 w-4" />
                      <span>Need to register another student under the same email?</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const retainedEmail = registrationResult.email;
                        clearRegistrationDraft(event.id, event.slug);
                        setFormValues({
                          email: retainedEmail,
                          leader_email: retainedEmail,
                        });
                        setErrors({});
                        setRegistrationResult(null);
                        setDuplicateRecord(null);
                        setJourneyStep("form");
                        window.scrollTo({ top: 350, behavior: "smooth" });
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-full border-2 border-[#121212] bg-[#FFD166] shadow-[2px_2px_0_0_#121212] px-5 py-2 font-quicksand text-xs font-black text-[#121212] hover:bg-[#FF6B35] hover:text-white transition-colors"
                    >
                      Register Another Student
                    </button>
                  </div>
                )}

                <div className="max-w-md mx-auto space-y-3 pt-1">
                  {registrationResult.liveTicketUrl && (
                    <Link
                      href={registrationResult.liveTicketUrl.replace(/^https?:\/\/[^/]+/, "")}
                      className="w-full min-h-[46px] py-3 rounded-full bg-[#FF6B35] hover:bg-[#E85A24] border-2 border-[#121212] shadow-[3px_3px_0_0_#121212] text-white font-quicksand font-black text-sm transition-colors flex items-center justify-center gap-2"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>View Verified Admission Pass</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadPassSvg}
                      className="flex-1 min-h-[44px] py-2.5 rounded-full border-2 border-[#121212] bg-[#FFFDF7] shadow-[2px_2px_0_0_#121212] text-[#121212] font-quicksand font-black text-xs hover:bg-[#FFD166]/40 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download SVG</span>
                    </button>
                    {!isRegistrationFull && (
                      <button
                        type="button"
                        onClick={() => {
                          clearRegistrationDraft(event.id, event.slug);
                          setJourneyStep("form");
                          setFormValues({});
                          setErrors({});
                          setExtraMemberCount(minExtraMembers);
                          setRegistrationResult(null);
                        }}
                        className="flex-1 min-h-[44px] py-2.5 rounded-full border-2 border-[#121212] bg-[#FFFDF7] shadow-[2px_2px_0_0_#121212] text-[#121212] font-quicksand font-black text-xs hover:bg-[#FFD166]/40 transition-colors"
                      >
                        Register Another
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : journeyStep === "review" ? (
              /* Retro FlowFest Review Step */
              <div className="space-y-6 max-w-2xl mx-auto">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#FFD166] border-2 border-[#121212] text-[#121212] px-3 py-0.5 font-quicksand text-[10px] font-black uppercase tracking-wider">
                      Step 2 of 2
                    </span>
                    <span className="font-quicksand text-xs font-black uppercase tracking-wider text-[#121212]/65">
                      Admission Summary
                    </span>
                  </div>
                  <h2 className="font-peachy text-2xl sm:text-3xl font-black text-[#121212]">
                    Review Your Details
                  </h2>
                  <p className="font-quicksand text-xs font-bold text-[#121212]/70">
                    Please verify your information before generating your official verified pass.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 flex items-center justify-between gap-2 font-quicksand text-xs">
                    <span className="text-[#121212]/70 font-bold">Selected Experience:</span>
                    <strong className="text-[#121212] font-black text-right">{event.title}</strong>
                  </div>

                  {formSchema.sections.map((section) => {
                    const visibleFields = section.fields.filter(
                      (f) => f.type !== "info" && isFieldVisible(f, formValues)
                    );
                    if (visibleFields.length === 0) return null;

                    return (
                      <div
                        key={section.id}
                        className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 sm:p-5 space-y-3 font-quicksand text-xs"
                      >
                        <h3 className="font-black text-[#121212] border-b-2 border-[#121212]/15 pb-2 text-[13px]">
                          {section.title}
                        </h3>
                        <div className="space-y-2">
                          {visibleFields.map((field) => {
                            const val = formValues[field.id];
                            let displayVal = "—";
                            if (val !== undefined && val !== null && val !== "") {
                              if (Array.isArray(val)) {
                                displayVal = val.join(", ");
                              } else if (typeof val === "boolean") {
                                displayVal = val ? "Yes" : "No";
                              } else {
                                displayVal = String(val);
                              }
                            }

                            return (
                              <div
                                key={field.id}
                                className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#121212]/15 gap-1"
                              >
                                <span className="text-[#121212]/70 shrink-0 font-bold sm:max-w-[45%]">
                                  {field.label}:
                                </span>
                                <span className="text-[#121212] font-black sm:text-right break-words">
                                  {displayVal}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {needsDynamicTeamRoster &&
                    (() => {
                      const enteredMembers = Array.from({ length: extraMemberCount }, (_, idx) => {
                        const i = idx + 1;
                        return {
                          index: i + 1,
                          name: String(formValues[`member_${i}_name`] || "").trim(),
                          email: String(formValues[`member_${i}_email`] || "").trim(),
                        };
                      }).filter((m) => m.name || m.email);

                      if (enteredMembers.length === 0) return null;

                      return (
                        <div className="rounded-2xl border-2 border-[#121212] bg-[#FFF8EE] p-4 sm:p-5 space-y-3 font-quicksand text-xs">
                          <h3 className="font-black text-[#121212] border-b-2 border-[#121212]/15 pb-2 text-[13px]">
                            Team Members Roster ({enteredMembers.length})
                          </h3>
                          <div className="space-y-2">
                            {enteredMembers.map((m) => (
                              <div
                                key={`rf-rev-member-${m.index}`}
                                className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#121212]/15 gap-1"
                              >
                                <span className="text-[#121212]/70 shrink-0 font-bold">
                                  Team Member #{m.index}:
                                </span>
                                <span className="text-[#121212] font-black sm:text-right break-words">
                                  {m.name || "—"} {m.email ? `(${m.email})` : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                </div>

                {duplicateRecord ? (
                  <div className="rounded-2xl border-2 border-[#121212] bg-[#FFD166]/45 p-4 font-quicksand text-xs text-[#121212] space-y-3">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-[#FF6B35]" />
                      <div className="space-y-1">
                        <p className="font-black text-sm">Already Registered</p>
                        <p className="font-bold leading-relaxed">
                          An active registration already exists for <strong>{duplicateRecord.email}</strong>.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRegistrationResult({
                          ...duplicateRecord,
                          isExisting: true,
                          isMockPreview: false,
                        });
                        setJourneyStep("confirmed");
                        window.scrollTo({ top: 350, behavior: "smooth" });
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#121212] text-white font-black text-xs px-5 py-2"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>View Existing Pass &rarr;</span>
                    </button>
                  </div>
                ) : submissionError ? (
                  <div
                    role="alert"
                    className="rounded-2xl border-2 border-[#121212] bg-red-100 p-4 font-quicksand text-xs text-red-900 flex items-start gap-3"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-black">Registration Issue</p>
                      <p className="font-bold">{submissionError}</p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmissionError(null);
                      setDuplicateRecord(null);
                      setJourneyStep("form");
                    }}
                    className="min-h-[46px] py-2.5 px-6 rounded-full border-2 border-[#121212] bg-[#FFFDF7] shadow-[3px_3px_0_0_#121212] text-[#121212] font-quicksand font-black text-xs hover:bg-[#FFD166]/40 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Edit Information</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || Boolean(duplicateRecord)}
                    onClick={handleFinalSubmit}
                    className="flex-1 min-h-[46px] py-3 px-6 rounded-full bg-[#FF6B35] hover:bg-[#E85A24] border-2 border-[#121212] shadow-[3px_3px_0_0_#121212] text-white font-quicksand font-black text-sm disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <span>Issuing Official Pass...</span>
                    ) : (
                      <>
                        <span>Confirm &amp; Claim Pass</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* Retro FlowFest Main Form Screen */
              <div className="space-y-6">
                <div className="space-y-1.5 border-b-2 border-[#121212]/15 pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#FFD166] border-2 border-[#121212] text-[#121212] px-3 py-0.5 font-quicksand text-[10px] font-black uppercase tracking-wider">
                        Step 1 of 2
                      </span>
                      <span className="font-quicksand text-xs font-black uppercase tracking-wider text-[#121212]/65">
                        Official Entry
                      </span>
                    </div>
                    <RetroRainbowPill className="h-2.5 w-14" />
                  </div>
                  <h2 className="font-peachy text-2xl sm:text-3xl font-black text-[#121212]">
                    {event.hasTeams ? "Register Your Team" : "Claim Your Pass"}
                  </h2>
                  <p className="font-quicksand text-xs sm:text-sm font-bold text-[#121212]/70 leading-relaxed">
                    Direct registration for student creators. Fill in the fields below to generate your official admission QR pass.
                  </p>
                </div>

                {draftRestored && (
                  <div className="rounded-2xl border-2 border-[#121212] bg-[#FFD166]/35 p-3.5 flex flex-wrap items-center justify-between gap-3 font-quicksand text-xs font-black text-[#121212]">
                    <span>Draft restored from your previous session.</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRegistrationDraft(event.id, event.slug);
                        setFormValues({});
                        setDraftRestored(false);
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-full border-2 border-[#121212] bg-[#FFFDF7] text-xs font-black hover:bg-[#FFD166] transition-colors shrink-0"
                    >
                      Start Fresh
                    </button>
                  </div>
                )}

                <form onSubmit={handleProceedToReview} noValidate className="space-y-6">
                  <DynamicFormRenderer
                    schema={formSchema}
                    values={formValues}
                    onChange={handleFieldChange}
                    errors={errors}
                    variant="retro"
                  />

                  {needsDynamicTeamRoster && (
                    <div className="rounded-3xl border-2 border-[#121212] bg-[#FFF8EE] p-5 shadow-[4px_4px_0_0_#121212] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#121212]/15 pb-3">
                        <div>
                          <h3 className="font-peachy text-lg font-black text-[#121212]">
                            Team Members Roster
                          </h3>
                          <p className="font-quicksand text-xs font-bold text-[#121212]/70">
                            Add{" "}
                            {minExtraMembers === maxExtraMembers
                              ? `${minExtraMembers}`
                              : `${minExtraMembers}–${maxExtraMembers}`}{" "}
                            additional team {maxExtraMembers === 1 ? "member" : "members"} alongside the Team Captain.
                          </p>
                        </div>
                        {extraMemberCount < maxExtraMembers && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraMemberCount((c) => Math.min(maxExtraMembers, c + 1))
                            }
                            className="min-h-[40px] px-4 py-2 rounded-full border-2 border-[#121212] bg-[#FFD166] shadow-[2px_2px_0_0_#121212] font-quicksand text-xs font-black text-[#121212] hover:bg-[#FF6B35] hover:text-white transition-colors shrink-0"
                          >
                            + Add Team Member
                          </button>
                        )}
                      </div>

                      <div className="space-y-4">
                        {Array.from({ length: extraMemberCount }, (_, idx) => {
                          const i = idx + 1;
                          const isRequired = i <= minExtraMembers;
                          return (
                            <div
                              key={i}
                              className="rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-quicksand text-xs font-black uppercase tracking-wider text-[#121212]">
                                  Team Member #{i + 1}{" "}
                                  {isRequired ? <span className="text-[#FF6B35]">*</span> : "(Optional)"}
                                </span>
                                {!isRequired && i === extraMemberCount && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleFieldChange(`member_${i}_name`, "");
                                      handleFieldChange(`member_${i}_email`, "");
                                      handleFieldChange(`member_${i}_phone`, "");
                                      handleFieldChange(`member_${i}_dept`, "");
                                      setExtraMemberCount((c) => Math.max(minExtraMembers, c - 1));
                                    }}
                                    className="font-quicksand text-[11px] font-black text-red-600 hover:underline px-2 py-1"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`rf_member_${i}_name`}
                                    className="block font-quicksand text-xs font-black uppercase tracking-wider text-[#121212]"
                                  >
                                    Full Name {isRequired && <span className="text-[#FF6B35]">*</span>}
                                  </label>
                                  <input
                                    id={`rf_member_${i}_name`}
                                    type="text"
                                    value={String(formValues[`member_${i}_name`] || "")}
                                    onChange={(e) => handleFieldChange(`member_${i}_name`, e.target.value)}
                                    placeholder={`Member ${i + 1} full name`}
                                    className="w-full h-12 rounded-xl border-2 border-[#121212] bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-[#121212] placeholder:text-[#121212]/40 outline-none focus:ring-2 focus:ring-[#FF6B35]"
                                  />
                                  {errors[`member_${i}_name`] && (
                                    <p role="alert" className="font-quicksand text-[11px] font-black text-red-600">
                                      {errors[`member_${i}_name`]}
                                    </p>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`rf_member_${i}_email`}
                                    className="block font-quicksand text-xs font-black uppercase tracking-wider text-[#121212]"
                                  >
                                    Email Address {isRequired && <span className="text-[#FF6B35]">*</span>}
                                  </label>
                                  <input
                                    id={`rf_member_${i}_email`}
                                    type="email"
                                    value={String(formValues[`member_${i}_email`] || "")}
                                    onChange={(e) => handleFieldChange(`member_${i}_email`, e.target.value)}
                                    placeholder={`member${i + 1}@example.com`}
                                    className="w-full h-12 rounded-xl border-2 border-[#121212] bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-[#121212] placeholder:text-[#121212]/40 outline-none focus:ring-2 focus:ring-[#FF6B35]"
                                  />
                                  {errors[`member_${i}_email`] && (
                                    <p role="alert" className="font-quicksand text-[11px] font-black text-red-600">
                                      {errors[`member_${i}_email`]}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 space-y-3">
                    <button
                      type="submit"
                      className="w-full min-h-[50px] py-3.5 px-8 rounded-full bg-[#FF6B35] hover:bg-[#E85A24] border-2 border-[#121212] shadow-[4px_4px_0_0_#121212] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none text-white font-quicksand font-black text-sm transition-all flex items-center justify-center gap-2"
                    >
                      <span>Review Registration &amp; Claim Pass</span>
                      <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                    </button>

                    <div className="flex items-center justify-center gap-2 font-quicksand text-xs font-bold text-[#121212]/70 text-center">
                      <ShieldCheck className="h-4 w-4 text-[#2EC4B6] shrink-0" />
                      <span>
                        Instant verified admission. Scannable QR pass sent directly to your email.
                      </span>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </section>
        </main>
      </div>
    );
  }

  if (isPetalPopMemphis) {
    const validPerks = (event.heroCardConfig?.perks || []).filter(
      (p) => p && p.title && p.title.trim().length > 0
    );
    const validSponsors = (event.heroCardConfig?.sponsors || []).filter(
      (s) => s && s.name && s.name.trim().length > 0
    );

    return (
      <div className="min-h-screen bg-[#FFF9EF] text-[#172033] selection:bg-[#FFD600] selection:text-[#172033] overflow-x-hidden">
        <ToastContainer />

        {/* Full-Width Sunburst Memphis Hero Banner */}
        <header className="relative overflow-hidden bg-[#FFD600] border-b border-[#E5C200]">
          {/* Decorative Memphis Geometric SVG Background Accent */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 220"
            fill="none"
            className="pointer-events-none select-none absolute right-0 top-0 h-full w-[320px] opacity-90 hidden md:block"
            preserveAspectRatio="xMaxYMid slice"
          >
            <path d="M 40 0 A 84 84 0 0 0 124 84 L 124 0 Z" fill="#1769E8" />
            <rect x="124" y="0" width="70" height="84" fill="#FFFDF7" />
            <line x1="126" y1="18" x2="174" y2="-24" stroke="#172033" strokeWidth="7" />
            <line x1="126" y1="38" x2="192" y2="-20" stroke="#172033" strokeWidth="7" />
            <line x1="126" y1="58" x2="200" y2="-6" stroke="#172033" strokeWidth="7" />
            <line x1="136" y1="84" x2="200" y2="24" stroke="#172033" strokeWidth="7" />
            <path d="M 194 0 A 90 90 0 0 1 194 180 Z" fill="#F04438" />
            {[0, 1, 2, 3, 4].map((c) =>
              [0, 1, 2, 3].map((r) => (
                <circle
                  key={`mp-dot-${c}-${r}`}
                  cx={286 + c * 14}
                  cy={124 + r * 14}
                  r="2.4"
                  fill="#172033"
                />
              ))
            )}
          </svg>

          <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
            {/* Brand Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-[#172033]/12">
              <div className="flex items-center gap-2.5">
                <MemphisBrandStarburst size={28} />
                <div>
                  <span className="block text-sm font-black tracking-tight text-[#172033] leading-none">
                    SketchHUB
                  </span>
                  <span className="block text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#172033]/75 mt-0.5">
                    {event.heroCardConfig?.kicker || "OFFICIAL CAMPUS EVENT"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-[11px] font-extrabold text-[#172033]">
                  {event.category}
                </span>
                <span className="rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-[11px] font-bold text-[#172033]">
                  {event.hasTeams ? "Team Format" : "Individual"}
                </span>
                {registrationStatusBadge}
              </div>
            </div>

            {/* Hero Two-Column Content */}
            <div className="pt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
              <div className="lg:col-span-7 space-y-4">
                {event.heroCardConfig?.bubbleText && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-[11px] font-extrabold text-[#172033]">
                    <Sparkles className="h-3.5 w-3.5 text-[#F04438]" />
                    <span>{event.heroCardConfig.bubbleText}</span>
                  </span>
                )}

                <div className="flex flex-wrap items-end gap-3">
                  <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-[#172033] leading-[1.06]">
                    {event.title}
                  </h1>
                  <span
                    className="h-1.5 w-12 rounded-full bg-[#F04438] mb-2 shrink-0"
                    aria-hidden="true"
                  />
                </div>

                <p className="text-sm sm:text-base font-medium text-[#172033]/85 leading-relaxed max-w-2xl">
                  {event.shortDescription || event.description}
                </p>

                {/* Crisp Date / Venue / Capacity Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-xs font-bold text-[#172033]">
                    <Calendar className="h-3.5 w-3.5 text-[#1769E8]" />
                    <span>{formatDate(event.startDate)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-xs font-bold text-[#172033]">
                    <MapPin className="h-3.5 w-3.5 text-[#F04438]" />
                    <span>{event.venue}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF7] border border-[#172033]/15 px-3 py-1 text-xs font-bold text-[#172033]">
                    <Users className="h-3.5 w-3.5 text-[#22A06B]" />
                    <span>Capacity: {event.capacity}</span>
                  </span>
                </div>

                {/* Primary CTA Row */}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  {isRegistrationOpen ? (
                    <a
                      href="#register"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#172033] px-7 py-2.5 text-sm font-extrabold text-[#FFFDF7] hover:bg-[#24304A] transition-colors"
                    >
                      <span>{event.heroCardConfig?.buttonText || "Get Pass Now"}</span>
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  ) : (
                    <span className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#172033]/20 bg-[#FFFDF7] px-5 py-2.5 text-xs font-extrabold text-[#172033]">
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {isRegistrationFull
                          ? "Capacity Full"
                          : isRegistrationClosed
                          ? "Registration Closed"
                          : "Opening Soon"}
                      </span>
                    </span>
                  )}

                  {hasPrivateCommunityGroup && (
                    <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-1.5 text-[11px] font-extrabold text-[#166534]">
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Private WhatsApp Group Unlocked After Registration</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Inset Event Cover Image */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl border-2 border-[#172033]/15 bg-[#FFFDF7] p-2">
                  <div className="relative aspect-[16/11] w-full overflow-hidden rounded-xl bg-[#172033]">
                    {hasPosterImage && displayPosterUrl ? (
                      <img
                        src={displayPosterUrl}
                        alt={event.title}
                        onError={() => setPosterFailed(true)}
                        style={{ objectPosition: focalPoint }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center p-6 text-center bg-[#172033]">
                        <span className="text-xl font-black text-[#FFD600] tracking-tight">
                          {event.title}
                        </span>
                      </div>
                    )}
                    {event.heroCardConfig?.photoBadge && (
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-[#172033] text-[#FFFDF7] px-3 py-1 text-[10.5px] font-extrabold">
                        {event.heroCardConfig.photoBadge}
                      </span>
                    )}
                  </div>
                  {event.heroCardConfig?.photoCaption && (
                    <div className="px-2 pt-2 pb-0.5 flex items-center justify-between text-[11px] font-bold text-[#172033]">
                      <span>{event.heroCardConfig.photoCaption}</span>
                      <span className="h-1.5 w-6 rounded-full bg-[#1769E8]" aria-hidden="true" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Stack */}
        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-16 space-y-6">
          {/* 4 Flat Memphis Spec Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 flex items-start gap-3.5">
              <MemphisCornerAccent variant="sunburst" className="h-8 w-8" />
              <div className="w-10 h-10 rounded-xl bg-[#EDE9FE] text-[#4C1D95] flex items-center justify-center shrink-0">
                <Calendar className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 relative z-10">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                  Date &amp; Timing
                </div>
                <div className="text-xs font-extrabold text-[#172033] mt-0.5 break-words">
                  {formatDate(event.startDate)}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 flex items-start gap-3.5">
              <MemphisCornerAccent variant="cobalt" className="h-8 w-8" />
              <div className="w-10 h-10 rounded-xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center shrink-0">
                <MapPin className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 relative z-10">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                  Venue &amp; Mode
                </div>
                <div className="text-xs font-extrabold text-[#172033] mt-0.5 break-words">
                  {event.venue} ({event.venueMode})
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center shrink-0">
                <Clock className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 relative z-10">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                  Registration Closes
                </div>
                <div className="text-xs font-extrabold text-[#172033] mt-0.5 break-words">
                  {formatDate(event.endDate || event.startDate)}
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 flex items-start gap-3.5">
              <MemphisCornerAccent variant="coral" className="h-8 w-8" />
              <div className="w-10 h-10 rounded-xl bg-[#FEF08A] text-[#854D0E] flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 relative z-10">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                  Format &amp; Fee
                </div>
                <div className="text-xs font-extrabold text-[#172033] mt-0.5 break-words">
                  {event.hasTeams
                    ? `Team (${event.minTeamSize || 2}-${event.maxTeamSize || 4}) • Free`
                    : "Individual • Free"}
                </div>
              </div>
            </div>
          </section>

          {/* Optional Participant Perks Showcase */}
          {validPerks.length > 0 && (
            <section className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 sm:p-7 space-y-5">
              <MemphisCornerAccent variant="sunburst" />
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF08A] text-[#172033]">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#5C6475]">
                      Included With Your Pass
                    </span>
                    <h2 className="text-lg font-black text-[#172033] tracking-tight">
                      Participant Perks &amp; Benefits
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-[#FFF9EF] border border-[#DDD6C5] px-3 py-1 text-[11px] font-extrabold text-[#172033]">
                  {validPerks.length} {validPerks.length === 1 ? "Perk" : "Perks"}
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validPerks.map((perk, idx) => (
                  <div
                    key={`mp-perk-${idx}`}
                    className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 space-y-2"
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFD600] text-[#172033] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                      <Sparkles className="h-2.5 w-2.5" />
                      {perk.badge?.trim() || "PERK"}
                    </span>
                    <h3 className="text-sm font-extrabold text-[#172033] leading-snug">
                      {perk.title}
                    </h3>
                    {perk.description && perk.description.trim() && (
                      <p className="text-xs font-medium text-[#5C6475] leading-relaxed">
                        {perk.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Optional Sponsors Showcase */}
          {validSponsors.length > 0 && (
            <section className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 sm:p-7 space-y-5">
              <MemphisCornerAccent variant="cobalt" />
              <div className="relative z-10 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#1E40AF]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#5C6475]">
                    Backed &amp; Powered By
                  </span>
                  <h2 className="text-lg font-black text-[#172033] tracking-tight">
                    Official Sponsors &amp; Partners
                  </h2>
                </div>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validSponsors.map((sp, idx) => {
                  const initials = sp.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || "")
                    .join("");
                  const hasWebsite = Boolean(
                    sp.website && /^https?:\/\//i.test(sp.website.trim())
                  );
                  const inner = (
                    <div className="flex items-center gap-3.5 rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 transition-colors hover:border-[#1769E8] h-full">
                      {sp.logoUrl && sp.logoUrl.trim() ? (
                        <div className="h-12 w-12 rounded-xl bg-[#FFFDF7] border border-[#DDD6C5] p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={sp.logoUrl.trim()}
                            alt={sp.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-[#172033] text-[#FFD600] font-black text-sm flex items-center justify-center shrink-0 tracking-wider">
                          {initials || "SP"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {sp.tier && sp.tier.trim() && (
                          <span className="inline-block text-[9.5px] font-extrabold uppercase tracking-widest text-[#1769E8]">
                            {sp.tier}
                          </span>
                        )}
                        <div className="text-sm font-extrabold text-[#172033] truncate flex items-center gap-1.5">
                          <span className="truncate">{sp.name}</span>
                          {hasWebsite && (
                            <ExternalLink className="h-3 w-3 text-[#5C6475] shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>
                  );

                  return hasWebsite ? (
                    <a
                      key={`mp-sp-${idx}`}
                      href={sp.website!.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div key={`mp-sp-${idx}`}>{inner}</div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Description, Rounds & Organizer Card */}
          <section className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 sm:p-8 space-y-6">
            <MemphisCornerAccent variant="coral" />
            <div className="relative z-10 space-y-2">
              <h2 className="text-lg font-black text-[#172033] tracking-tight">
                About this Experience
              </h2>
              <p className="text-sm font-medium text-[#475063] leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>

            <div className="relative z-10 rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                  Eligibility &amp; Admission
                </span>
                <p className="text-xs font-bold text-[#172033]">
                  {event.hasTeams
                    ? `Open to eligible campus teams of ${event.minTeamSize || 2} to ${event.maxTeamSize || 4} participants.`
                    : "Open to all registered student creators, developers, and designers."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full bg-[#172033] text-[#FFFDF7] text-[11px] font-extrabold">
                  Free Admission
                </span>
                <span className="px-3 py-1 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033]">
                  Capacity: {event.capacity}
                </span>
              </div>
            </div>

            {eventRounds.length > 0 && (
              <div className="relative z-10 border-t border-[#E8E1D1] pt-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Layers className="h-4.5 w-4.5 text-[#172033]" />
                  <h3 className="text-base font-black text-[#172033]">
                    Competition Stages &amp; Rounds
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {eventRounds.map((rnd) => (
                    <div
                      key={rnd.id}
                      className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1769E8]">
                          Stage {rnd.order}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[10px] font-extrabold text-[#172033] capitalize">
                          {rnd.status.replace("_", " ")}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-[#172033]">
                        {rnd.name}
                      </h4>
                      <p className="text-xs font-medium text-[#5C6475]">
                        Venue: {rnd.venue}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="relative z-10 border-t border-[#E8E1D1] pt-6 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-[#172033]" />
                <h3 className="text-base font-black text-[#172033]">
                  Organized by
                </h3>
              </div>
              <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold text-[#172033]">
                    Sketch Campus Operations Team
                  </p>
                  <p className="text-xs font-medium text-[#5C6475]">
                    Official Host &amp; Event Management Group
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {event.contactEmail && (
                    <a
                      href={`mailto:${event.contactEmail}`}
                      className="inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{event.contactEmail}</span>
                    </a>
                  )}
                  {event.contactPhone && (
                    <a
                      href={`tel:${event.contactPhone}`}
                      className="inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{event.contactPhone}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* REGISTRATION SECTION */}
          <section
            id="register"
            className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 sm:p-8"
          >
            <MemphisCornerAccent variant="sunburst" />

            {!(journeyStep === "confirmed" && registrationResult) && isRegistrationClosed ? (
              <div className="relative z-10 py-8 text-center space-y-4 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#B91C1C]">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-black text-[#172033]">
                    Registration is Closed
                  </h2>
                  <p className="text-xs font-medium text-[#5C6475] leading-relaxed">
                    Registrations for this experience are now officially closed. If you already hold a confirmed ticket pass, present your QR code at the desk on event day.
                  </p>
                </div>
                {event.contactEmail && (
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Inquiry for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-5 py-2.5 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Contact Organizing Team</span>
                  </a>
                )}
              </div>
            ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationFull ? (
              <div className="relative z-10 py-8 text-center space-y-4 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF08A] text-[#854D0E]">
                  <Users className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-black text-[#172033]">
                    Event Capacity Reached
                  </h2>
                  <p className="text-xs font-medium text-[#5C6475] leading-relaxed">
                    All {event.capacity} seats for {event.title} have been reserved. Registration is currently full.
                  </p>
                </div>
                {event.contactEmail && (
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Waitlist Request for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-5 py-2.5 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Request Waitlist Admission</span>
                  </a>
                )}
              </div>
            ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationUpcoming ? (
              <div className="relative z-10 py-8 text-center space-y-3 max-w-md mx-auto">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#1E40AF]">
                  <Clock className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-black text-[#172033]">
                  Registration Opening Soon
                </h2>
                <p className="text-xs font-medium text-[#5C6475] leading-relaxed">
                  Official registration for {event.title} is scheduled to open shortly. Check back soon for updates.
                </p>
              </div>
            ) : journeyStep === "confirmed" && registrationResult ? (
              /* Memphis Confirmation & Digital Pass Screen */
              <div className="relative z-10 space-y-6">
                <div className="text-center space-y-2.5">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#22A06B] text-[#FFFDF7]">
                    <Check className="h-7 w-7 stroke-[3]" />
                  </div>
                  <h2 className="text-2xl font-black text-[#172033]">
                    {Boolean(registrationResult.isMockPreview ?? isPreview)
                      ? "Preview Registration Recorded"
                      : "Registration Confirmed!"}
                  </h2>
                  <p className="text-xs font-medium text-[#5C6475] max-w-md mx-auto leading-relaxed">
                    {Boolean(registrationResult.isMockPreview ?? isPreview)
                      ? "A simulated participant pass has been generated in Preview Mode for "
                      : "Your official participant event pass has been generated for "}
                    <strong className="text-[#172033]">
                      {registrationResult.email}
                    </strong>
                    .
                  </p>
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#DCFCE7] border border-[#BBF7D0] text-[11px] font-extrabold text-[#166534]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {Boolean(registrationResult.isMockPreview ?? isPreview)
                        ? "Client Preview Credential"
                        : "Verified Admission Credential"}
                    </span>
                  </div>
                </div>

                {customTicketDesign ? (
                  <div className="max-w-2xl mx-auto flex justify-center py-2 px-1 overflow-x-auto">
                    <UnifiedTicketCard
                      responsive={true}
                      design={customTicketDesign}
                      event={{
                        title: event.title,
                        category: event.category,
                        venue: event.venue,
                        venueMode: event.venueMode,
                        startDate: event.startDate,
                        endDate: event.endDate,
                        organizerName: "SKETCH",
                      }}
                      attendee={{
                        name: registrationResult.attendeeName,
                        email: registrationResult.email,
                        ticketNumber:
                          registrationResult.ticketNumber ||
                          registrationResult.registrationId,
                        teamName: registrationResult.teamName || null,
                        ticketStatus: "active",
                        attendanceStatus: "not_checked_in",
                      }}
                      qr={{
                        type: "static",
                        qrDataUrl: confirmationQrDataUrl,
                        isLoading: !confirmationQrDataUrl,
                      }}
                    />
                  </div>
                ) : (
                  /* Authentic Petal Pop × Memphis Digital Pass */
                  <div className="max-w-md mx-auto overflow-hidden rounded-3xl border-2 border-[#172033] bg-[#FFFDF7] text-[#172033]">
                    <div className="bg-[#FFD600] p-5 border-b border-[#E5C200]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MemphisBrandStarburst size={20} />
                          <span className="text-xs font-black tracking-[0.16em] uppercase text-[#172033]">
                            SKETCHHUB PASS
                          </span>
                        </div>
                        <span className="font-mono text-[11px] font-extrabold text-[#172033] bg-[#FFFDF7] px-2.5 py-1 rounded-lg border border-[#172033]/15">
                          {registrationResult.ticketNumber ||
                            registrationResult.registrationId}
                        </span>
                      </div>
                      <h3 className="mt-4 text-xl font-black tracking-tight text-[#172033] leading-snug">
                        {event.title}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-[#172033]/85">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#1769E8]" />
                          {formatDate(event.startDate)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#F04438]" />
                          {event.venue}
                        </span>
                      </div>
                    </div>

                    <div className="px-6 py-6 flex flex-col items-center justify-center bg-[#FFF9EF] border-b-2 border-dashed border-[#DDD6C5]">
                      <div className="p-3 rounded-2xl bg-white border border-[#DDD6C5]">
                        {confirmationQrDataUrl ? (
                          <img
                            src={confirmationQrDataUrl}
                            alt="Admission QR Code"
                            className="w-40 h-40 object-contain"
                          />
                        ) : (
                          <div className="w-40 h-40 flex items-center justify-center text-xs font-semibold text-[#5C6475]">
                            Generating QR...
                          </div>
                        )}
                      </div>
                      <p className="mt-3 font-mono text-[10px] font-bold text-[#5C6475] uppercase tracking-widest">
                        Present at Check-in Desk
                      </p>
                    </div>

                    <div className="p-5 flex items-center justify-between gap-4 bg-[#FFFDF7]">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                          Holder
                        </span>
                        <span className="text-sm font-black text-[#172033] truncate block">
                          {registrationResult.attendeeName}
                        </span>
                      </div>
                      {registrationResult.teamName ? (
                        <div className="text-right min-w-0">
                          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                            Team
                          </span>
                          <span className="text-xs font-black text-[#1769E8] truncate block">
                            {registrationResult.teamName}
                          </span>
                        </div>
                      ) : (
                        <div className="text-right">
                          <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#5C6475]">
                            Status
                          </span>
                          <span className="text-xs font-black text-[#22A06B]">
                            Confirmed
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Participants-Only WhatsApp Group */}
                {unlockedCommunityLink && (
                  <div className="max-w-md mx-auto rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] p-5 text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#166534] text-[#FFFDF7] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                      <MessageCircle className="h-3 w-3" />
                      <span>Participants-Only Group</span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-black text-[#166534]">
                        Join the Official Event WhatsApp Group
                      </h3>
                      <p className="text-xs font-medium text-[#166534]/85 leading-relaxed">
                        Receive live schedule announcements, room updates, and organizer alerts exclusively for confirmed attendees.
                      </p>
                    </div>
                    <a
                      href={unlockedCommunityLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#166534] hover:bg-[#14532D] text-[#FFFDF7] px-6 py-2.5 text-xs font-extrabold transition-colors"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Join WhatsApp Group</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}

                {Boolean(
                  event.allowSharedEmail ||
                    (event.registrationForm as any)?.allowSharedEmail
                ) && (
                  <div className="max-w-md mx-auto rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-5 text-center space-y-2.5">
                    <div className="flex items-center justify-center gap-2 text-xs font-extrabold text-[#172033]">
                      <Users className="h-4 w-4" />
                      <span>
                        Need to register another student under the same email?
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const retainedEmail = registrationResult.email;
                        clearRegistrationDraft(event.id, event.slug);
                        setFormValues({
                          email: retainedEmail,
                          leader_email: retainedEmail,
                        });
                        setErrors({});
                        setRegistrationResult(null);
                        setDuplicateRecord(null);
                        setJourneyStep("form");
                        window.scrollTo({ top: 350, behavior: "smooth" });
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-5 py-2 text-xs font-extrabold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                    >
                      Register Another Student
                    </button>
                  </div>
                )}

                <div className="max-w-md mx-auto space-y-3 pt-1">
                  {registrationResult.liveTicketUrl && (
                    <Link
                      href={registrationResult.liveTicketUrl.replace(
                        /^https?:\/\/[^/]+/,
                        ""
                      )}
                      className="w-full min-h-[46px] py-3 rounded-full bg-[#172033] text-[#FFFDF7] font-extrabold text-sm hover:bg-[#24304A] transition-colors flex items-center justify-center gap-2"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>View Verified Admission Pass</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadPassSvg}
                      className="flex-1 min-h-[44px] py-2.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] font-extrabold text-xs hover:bg-[#FAF4E6] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download SVG</span>
                    </button>
                    {!isRegistrationFull && (
                      <button
                        type="button"
                        onClick={() => {
                          clearRegistrationDraft(event.id, event.slug);
                          setJourneyStep("form");
                          setFormValues({});
                          setErrors({});
                          setExtraMemberCount(minExtraMembers);
                          setRegistrationResult(null);
                        }}
                        className="flex-1 min-h-[44px] py-2.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] font-extrabold text-xs hover:bg-[#FAF4E6] transition-colors"
                      >
                        Register Another
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : journeyStep === "review" ? (
              /* Memphis Review Step */
              <div className="relative z-10 space-y-6 max-w-2xl mx-auto">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#FFD600] text-[#172033] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                      Step 2 of 2
                    </span>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#5C6475]">
                      Admission Summary
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-[#172033]">
                    Review Your Details
                  </h2>
                  <p className="text-xs font-medium text-[#5C6475]">
                    Please verify your information before generating your official verified pass.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-4 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#5C6475] font-semibold">
                      Selected Experience:
                    </span>
                    <strong className="text-[#172033] font-extrabold text-right">
                      {event.title}
                    </strong>
                  </div>

                  {formSchema.sections.map((section) => {
                    const visibleFields = section.fields.filter(
                      (f) => f.type !== "info" && isFieldVisible(f, formValues)
                    );
                    if (visibleFields.length === 0) return null;

                    return (
                      <div
                        key={section.id}
                        className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-5 space-y-3 text-xs"
                      >
                        <h3 className="font-extrabold text-[#172033] border-b border-[#E8E1D1] pb-2 text-[13px]">
                          {section.title}
                        </h3>
                        <div className="space-y-2">
                          {visibleFields.map((field) => {
                            const val = formValues[field.id];
                            let displayVal = "—";
                            if (
                              val !== undefined &&
                              val !== null &&
                              val !== ""
                            ) {
                              if (Array.isArray(val)) {
                                displayVal = val.join(", ");
                              } else if (typeof val === "boolean") {
                                displayVal = val ? "Yes" : "No";
                              } else {
                                displayVal = String(val);
                              }
                            }

                            return (
                              <div
                                key={field.id}
                                className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#E8E1D1]/70 gap-1"
                              >
                                <span className="text-[#5C6475] shrink-0 font-semibold sm:max-w-[45%]">
                                  {field.label}:
                                </span>
                                <span className="text-[#172033] font-extrabold sm:text-right break-words">
                                  {displayVal}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {needsDynamicTeamRoster &&
                    (() => {
                      const enteredMembers = Array.from(
                        { length: extraMemberCount },
                        (_, idx) => {
                          const i = idx + 1;
                          return {
                            index: i + 1,
                            name: String(
                              formValues[`member_${i}_name`] || ""
                            ).trim(),
                            email: String(
                              formValues[`member_${i}_email`] || ""
                            ).trim(),
                          };
                        }
                      ).filter((m) => m.name || m.email);

                      if (enteredMembers.length === 0) return null;

                      return (
                        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-5 space-y-3 text-xs">
                          <h3 className="font-extrabold text-[#172033] border-b border-[#E8E1D1] pb-2 text-[13px]">
                            Team Members Roster ({enteredMembers.length})
                          </h3>
                          <div className="space-y-2">
                            {enteredMembers.map((m) => (
                              <div
                                key={`mp-rev-member-${m.index}`}
                                className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#E8E1D1]/70 gap-1"
                              >
                                <span className="text-[#5C6475] shrink-0 font-semibold">
                                  Team Member #{m.index}:
                                </span>
                                <span className="text-[#172033] font-extrabold sm:text-right break-words">
                                  {m.name || "—"}{" "}
                                  {m.email ? `(${m.email})` : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                </div>

                {duplicateRecord ? (
                  <div className="rounded-2xl border border-[#E5C200] bg-[#FFFBE6] p-4 text-xs text-[#172033] space-y-3">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-[#F04438]" />
                      <div className="space-y-1">
                        <p className="font-extrabold text-sm">
                          Already Registered
                        </p>
                        <p className="leading-relaxed">
                          An active registration already exists for{" "}
                          <strong>{duplicateRecord.email}</strong>.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRegistrationResult({
                          ...duplicateRecord,
                          isExisting: true,
                          isMockPreview: false,
                        });
                        setJourneyStep("confirmed");
                        window.scrollTo({ top: 350, behavior: "smooth" });
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#172033] hover:bg-[#24304A] text-[#FFFDF7] font-extrabold text-xs px-5 py-2 transition-colors"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>View Existing Pass &rarr;</span>
                    </button>
                  </div>
                ) : submissionError ? (
                  <div
                    role="alert"
                    className="rounded-2xl border border-[#FECDD3] bg-[#FEE2E2] p-4 text-xs text-[#B91C1C] flex items-start gap-3"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-extrabold">Registration Issue</p>
                      <p>{submissionError}</p>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmissionError(null);
                      setDuplicateRecord(null);
                      setJourneyStep("form");
                    }}
                    className="min-h-[46px] py-2.5 px-6 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] font-extrabold text-xs hover:bg-[#FAF4E6] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Edit Information</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting || Boolean(duplicateRecord)}
                    onClick={handleFinalSubmit}
                    className="flex-1 min-h-[46px] py-3 px-6 rounded-full bg-[#172033] text-[#FFFDF7] font-extrabold text-sm hover:bg-[#24304A] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <span>Issuing Official Pass...</span>
                    ) : (
                      <>
                        <span>Confirm &amp; Claim Pass</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* Memphis Main Form Screen */
              <div className="relative z-10 space-y-6">
                <div className="space-y-1.5 border-b border-[#E8E1D1] pb-5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#FFD600] text-[#172033] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                      Step 1 of 2
                    </span>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#5C6475]">
                      Official Entry
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-[#172033]">
                    {event.hasTeams ? "Register Your Team" : "Claim Your Pass"}
                  </h2>
                  <p className="text-xs sm:text-sm font-medium text-[#5C6475] leading-relaxed">
                    Direct registration for student creators. Fill in the fields below to generate your official admission QR pass.
                  </p>
                </div>

                {draftRestored && (
                  <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-3.5 flex items-center justify-between gap-3 text-xs font-bold text-[#172033]">
                    <span>Draft restored from your previous session.</span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRegistrationDraft(event.id, event.slug);
                        setFormValues({});
                        setDraftRestored(false);
                      }}
                      className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-xs font-extrabold hover:bg-[#FAF4E6] transition-colors shrink-0"
                    >
                      Start Fresh
                    </button>
                  </div>
                )}

                <form
                  onSubmit={handleProceedToReview}
                  noValidate
                  className="space-y-6"
                >
                  <DynamicFormRenderer
                    schema={formSchema}
                    values={formValues}
                    onChange={handleFieldChange}
                    errors={errors}
                    variant="default"
                  />

                  {needsDynamicTeamRoster && (
                    <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFF9EF] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2 border-b border-[#E8E1D1] pb-3">
                        <div>
                          <h3 className="text-sm font-extrabold text-[#172033]">
                            Team Members Roster
                          </h3>
                          <p className="text-[11px] font-medium text-[#5C6475]">
                            Add{" "}
                            {minExtraMembers === maxExtraMembers
                              ? `${minExtraMembers}`
                              : `${minExtraMembers}–${maxExtraMembers}`}{" "}
                            additional team{" "}
                            {maxExtraMembers === 1 ? "member" : "members"}{" "}
                            alongside the Team Captain.
                          </p>
                        </div>
                        {extraMemberCount < maxExtraMembers && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraMemberCount((c) =>
                                Math.min(maxExtraMembers, c + 1)
                              )
                            }
                            className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-xs font-extrabold text-[#172033] hover:bg-[#FAF4E6] transition-colors shrink-0"
                          >
                            + Add Team Member
                          </button>
                        )}
                      </div>

                      <div className="space-y-4">
                        {Array.from({ length: extraMemberCount }, (_, idx) => {
                          const i = idx + 1;
                          const isRequired = i <= minExtraMembers;
                          return (
                            <div
                              key={i}
                              className="rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-extrabold text-[#172033]">
                                  Team Member #{i + 1}{" "}
                                  {isRequired ? (
                                    <span className="text-[#F04438]">*</span>
                                  ) : (
                                    "(Optional)"
                                  )}
                                </span>
                                {!isRequired && i === extraMemberCount && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleFieldChange(`member_${i}_name`, "");
                                      handleFieldChange(
                                        `member_${i}_email`,
                                        ""
                                      );
                                      handleFieldChange(
                                        `member_${i}_phone`,
                                        ""
                                      );
                                      handleFieldChange(`member_${i}_dept`, "");
                                      setExtraMemberCount((c) =>
                                        Math.max(minExtraMembers, c - 1)
                                      );
                                    }}
                                    className="text-[11px] font-bold text-[#F04438] hover:underline px-2 py-1"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`member_${i}_name`}
                                    className="block text-xs font-extrabold text-[#172033]"
                                  >
                                    Full Name{" "}
                                    {isRequired && (
                                      <span className="text-[#F04438]">*</span>
                                    )}
                                  </label>
                                  <input
                                    id={`member_${i}_name`}
                                    type="text"
                                    value={String(
                                      formValues[`member_${i}_name`] || ""
                                    )}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        `member_${i}_name`,
                                        e.target.value
                                      )
                                    }
                                    placeholder={`Member ${i + 1} full name`}
                                    className="w-full h-11 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 text-sm text-[#172033] placeholder:text-[#7A8394] outline-none focus:border-[#1769E8] focus:ring-2 focus:ring-[#1769E8]/20 transition-colors"
                                  />
                                  {errors[`member_${i}_name`] && (
                                    <p
                                      role="alert"
                                      className="text-[11px] font-semibold text-[#F04438]"
                                    >
                                      {errors[`member_${i}_name`]}
                                    </p>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <label
                                    htmlFor={`member_${i}_email`}
                                    className="block text-xs font-extrabold text-[#172033]"
                                  >
                                    Email Address{" "}
                                    {isRequired && (
                                      <span className="text-[#F04438]">*</span>
                                    )}
                                  </label>
                                  <input
                                    id={`member_${i}_email`}
                                    type="email"
                                    value={String(
                                      formValues[`member_${i}_email`] || ""
                                    )}
                                    onChange={(e) =>
                                      handleFieldChange(
                                        `member_${i}_email`,
                                        e.target.value
                                      )
                                    }
                                    placeholder={`member${i + 1}@example.com`}
                                    className="w-full h-11 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 text-sm text-[#172033] placeholder:text-[#7A8394] outline-none focus:border-[#1769E8] focus:ring-2 focus:ring-[#1769E8]/20 transition-colors"
                                  />
                                  {errors[`member_${i}_email`] && (
                                    <p
                                      role="alert"
                                      className="text-[11px] font-semibold text-[#F04438]"
                                    >
                                      {errors[`member_${i}_email`]}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 space-y-3">
                    <button
                      type="submit"
                      className="w-full min-h-[48px] py-3.5 px-8 rounded-full bg-[#172033] text-[#FFFDF7] font-extrabold text-sm hover:bg-[#24304A] transition-colors flex items-center justify-center gap-2"
                    >
                      <span>Review Registration &amp; Claim Pass</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#5C6475]">
                      <ShieldCheck className="h-4 w-4 text-[#22A06B] shrink-0" />
                      <span>
                        Instant verified admission. Scannable QR pass sent
                        directly to your email.
                      </span>
                    </div>
                  </div>
                </form>
              </div>
            )}
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className={`${styles.ambientWrapper} overflow-x-hidden`}>
      <ToastContainer />

      {/* Route-scoped Dynamic Blurred Event Cover Background Layer */}
      <div className={styles.ambientBackground} aria-hidden="true">
        {hasCoverImage && coverImageUrl ? (
          <img
            src={coverImageUrl}
            alt=""
            aria-hidden="true"
            onError={() => setBgImageFailed(true)}
            className={styles.ambientImage}
            style={{ objectPosition: focalPoint }}
          />
        ) : (
          <div className={styles.ambientFallback} />
        )}
        <div className={styles.ambientGlow} />
        <div
          className={styles.ambientOverlay}
          style={bgOverlayOpacity !== undefined ? { opacity: bgOverlayOpacity } : undefined}
        />
      </div>

      {/* Foreground Content - Sharp Monochrome Light + Dark UI */}
      <div className={`${styles.contentContainer} space-y-6 max-w-4xl mx-auto pb-16`}>
        {/* HERO CARD */}
        <section className="overflow-hidden rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] shadow-sm relative">
          {event.heroCardConfig?.bgImageUrl && (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center opacity-15 dark:opacity-10 pointer-events-none"
              style={{ backgroundImage: `url(${event.heroCardConfig.bgImageUrl})` }}
            />
          )}

          {/* Sharp Poster / Custom Hero Card Visual Header */}
          <div className="relative h-64 sm:h-88 w-full overflow-hidden bg-[#17191C]">
            {hasPosterImage && displayPosterUrl ? (
              <img
                src={displayPosterUrl}
                alt={event.title}
                onError={() => setPosterFailed(true)}
                style={{ objectPosition: focalPoint }}
                className="h-full w-full object-cover opacity-95 transition-transform duration-700 hover:scale-105"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#0A0C10] flex items-center justify-center p-6 text-center">
                <span className="text-xl sm:text-3xl font-extrabold text-white/90 tracking-tight">
                  {event.title}
                </span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#17191C] via-[#17191C]/45 to-transparent" />

            {/* Top Category & Status Badges */}
            <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/95 dark:bg-[#1B1E21]/95 px-3 py-1 text-xs font-bold text-[#17191C] dark:text-[#F1F2F3] border border-[#E5E7EA]/60 dark:border-[#30353A] backdrop-blur-sm">
                  {event.category}
                </span>
                <span className="rounded-full bg-white/90 dark:bg-[#1B1E21]/90 px-3 py-1 text-xs font-semibold text-[#34383D] dark:text-[#E5E7EA] border border-[#E5E7EA]/60 dark:border-[#30353A] backdrop-blur-sm">
                  {event.hasTeams ? "Team Format" : "Individual"}
                </span>
                {registrationStatusBadge}
              </div>

              {event.heroCardConfig?.photoBadge && (
                <span className="rounded-full bg-[#17191C]/85 text-white px-3 py-1 text-[11px] font-semibold border border-white/15 backdrop-blur-sm">
                  {event.heroCardConfig.photoBadge}
                </span>
              )}
            </div>

            {/* Bottom Poster Caption if customized */}
            {event.heroCardConfig?.photoCaption && (
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-white/85">
                <span className="font-medium">{event.heroCardConfig.photoCaption}</span>
              </div>
            )}
          </div>

          {/* Hero Body */}
          <div className="relative z-10 p-6 sm:p-8 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#656B73] dark:text-[#9CA3AF]">
                  {event.heroCardConfig?.kicker || "OFFICIAL CAMPUS EVENT"}
                </span>
                {event.heroCardConfig?.bubbleText && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F5F6] dark:bg-[#25292F] border border-[#E5E7EA] dark:border-[#30353A] px-3 py-0.5 text-[11px] font-semibold text-[#34383D] dark:text-[#E5E7EA]">
                    <Sparkles className="h-3 w-3 text-[#656B73] dark:text-[#9CA3AF]" />
                    <span>{event.heroCardConfig.bubbleText}</span>
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold text-[#17191C] dark:text-[#F1F2F3] tracking-tight leading-tight">
                {event.title}
              </h1>
            </div>

            <p className="text-sm sm:text-base text-[#656B73] dark:text-[#A6ADB5] leading-relaxed">
              {event.shortDescription || event.description}
            </p>

            {/* Primary CTA Row: Respects closed/full/upcoming state */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              {isRegistrationOpen ? (
                <a
                  href="#register"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] px-6 py-2.5 text-sm font-semibold text-white dark:text-[#111315] hover:bg-[#25292F] dark:hover:bg-white transition-colors shadow-sm"
                >
                  <span>{event.heroCardConfig?.buttonText || "Get Pass Now"}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#25292F] px-5 py-2.5 text-xs font-semibold text-[#656B73] dark:text-[#9CA3AF]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {isRegistrationFull
                      ? "Capacity Full"
                      : isRegistrationClosed
                      ? "Registration Closed"
                      : "Opening Soon"}
                  </span>
                </span>
              )}

              {hasPrivateCommunityGroup && (
                <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Private WhatsApp Group Unlocked After Registration</span>
                </span>
              )}
            </div>
          </div>
        </section>

        {/* EVENT SPECS GRID */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-4 shadow-sm flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#25292F] flex items-center justify-center text-[#17191C] dark:text-[#F1F2F3] shrink-0">
              <Calendar className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                Date & Timing
              </div>
              <div className="text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] mt-0.5 break-words">
                {formatDate(event.startDate)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-4 shadow-sm flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#25292F] flex items-center justify-center text-[#17191C] dark:text-[#F1F2F3] shrink-0">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                Venue & Mode
              </div>
              <div className="text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] mt-0.5 break-words">
                {event.venue} ({event.venueMode})
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-4 shadow-sm flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#25292F] flex items-center justify-center text-[#17191C] dark:text-[#F1F2F3] shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                Registration Closes
              </div>
              <div className="text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] mt-0.5 break-words">
                {formatDate(event.endDate || event.startDate)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-4 shadow-sm flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#25292F] flex items-center justify-center text-[#17191C] dark:text-[#F1F2F3] shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                Format & Fee
              </div>
              <div className="text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] mt-0.5 break-words">
                {event.hasTeams
                  ? `Team (${event.minTeamSize || 2}-${event.maxTeamSize || 4}) • Free`
                  : "Individual • Free"}
              </div>
            </div>
          </div>
        </section>

        {/* OPTIONAL PARTICIPANT PERKS & SWAG SHOWCASE */}
        {(() => {
          const validPerks = (event.heroCardConfig?.perks || []).filter(
            (p) => p && p.title && p.title.trim().length > 0
          );
          if (validPerks.length === 0) return null;
          return (
            <section className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                      Included With Your Pass
                    </span>
                    <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3] tracking-tight">
                      Participant Perks &amp; Benefits
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-[#F4F5F6] dark:bg-[#25292F] border border-[#E5E7EA] dark:border-[#30353A] px-3 py-1 text-[11px] font-semibold text-[#34383D] dark:text-[#E5E7EA]">
                  {validPerks.length} {validPerks.length === 1 ? "Perk" : "Perks"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validPerks.map((perk, idx) => (
                  <div
                    key={`perk-${idx}`}
                    className="group rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-gradient-to-br from-[#FBFBFD] to-[#F4F5F7] dark:from-[#16191D] dark:to-[#111316] p-4 space-y-2 transition-all hover:border-amber-500/40 hover:shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                        <Sparkles className="h-2.5 w-2.5" />
                        {perk.badge?.trim() || "PERK"}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3] leading-snug">
                      {perk.title}
                    </h3>
                    {perk.description && perk.description.trim() && (
                      <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                        {perk.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* OPTIONAL OFFICIAL SPONSORS & PARTNERS SHOWCASE */}
        {(() => {
          const validSponsors = (event.heroCardConfig?.sponsors || []).filter(
            (s) => s && s.name && s.name.trim().length > 0
          );
          if (validSponsors.length === 0) return null;
          return (
            <section className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315]">
                    <Award className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#656B73] dark:text-[#9CA3AF]">
                      Backed &amp; Powered By
                    </span>
                    <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3] tracking-tight">
                      Official Sponsors &amp; Partners
                    </h2>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {validSponsors.map((sp, idx) => {
                  const initials = sp.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || "")
                    .join("");
                  const hasWebsite = Boolean(sp.website && /^https?:\/\//i.test(sp.website.trim()));
                  const cardInner = (
                    <div className="flex items-center gap-3.5 rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-4 transition-all hover:border-[#17191C]/40 dark:hover:border-white/30 hover:shadow-md h-full">
                      {sp.logoUrl && sp.logoUrl.trim() ? (
                        <div className="h-12 w-12 rounded-xl bg-white border border-[#E5E7EA] p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={sp.logoUrl.trim()}
                            alt={sp.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-[#17191C] dark:bg-[#25292F] text-white font-extrabold text-sm flex items-center justify-center shrink-0 tracking-wider">
                          {initials || "SP"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        {sp.tier && sp.tier.trim() && (
                          <span className="inline-block text-[9.5px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                            {sp.tier}
                          </span>
                        )}
                        <div className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3] truncate flex items-center gap-1.5">
                          <span className="truncate">{sp.name}</span>
                          {hasWebsite && (
                            <ExternalLink className="h-3 w-3 text-[#656B73] shrink-0" />
                          )}
                        </div>
                      </div>
                    </div>
                  );

                  return hasWebsite ? (
                    <a
                      key={`sp-${idx}`}
                      href={sp.website!.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      {cardInner}
                    </a>
                  ) : (
                    <div key={`sp-${idx}`}>{cardInner}</div>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* EXPERIENCE DETAILS & CRITERIA */}
        {/* EXPERIENCE DETAILS & CRITERIA */}
        <section className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3] tracking-tight">
              About this Experience
            </h2>
            <p className="text-sm text-[#656B73] dark:text-[#A6ADB5] leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          </div>

          {/* Eligibility & Admission */}
          <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                Eligibility & Admission
              </span>
              <p className="text-xs font-medium text-[#17191C] dark:text-[#F1F2F3]">
                {event.hasTeams
                  ? `Open to eligible campus teams of ${event.minTeamSize || 2} to ${event.maxTeamSize || 4} participants.`
                  : "Open to all registered student creators, developers, and designers."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="px-3 py-1 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] text-[11px] font-semibold">
                Free Admission
              </span>
              <span className="px-3 py-1 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-xs font-medium text-[#34383D] dark:text-[#E5E7EA]">
                Capacity: {event.capacity}
              </span>
            </div>
          </div>

          {/* Rounds Progression if applicable */}
          {eventRounds.length > 0 && (
            <div className="border-t border-[#E5E7EA] dark:border-[#30353A] pt-6 space-y-4">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#17191C] dark:text-[#F1F2F3]" />
                <h3 className="text-base font-bold text-[#17191C] dark:text-[#F1F2F3]">
                  Competition Stages & Rounds
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {eventRounds.map((rnd) => (
                  <div
                    key={rnd.id}
                    className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                        Stage {rnd.order}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-[10px] font-semibold text-[#34383D] dark:text-[#E5E7EA] capitalize">
                        {rnd.status.replace("_", " ")}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3]">
                      {rnd.name}
                    </h4>
                    <p className="text-xs text-[#656B73] dark:text-[#9CA3AF]">
                      Venue: {rnd.venue}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Organized by Section */}
          <div className="border-t border-[#E5E7EA] dark:border-[#30353A] pt-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#17191C] dark:text-[#F1F2F3]" />
              <h3 className="text-base font-bold text-[#17191C] dark:text-[#F1F2F3]">
                Organized by
              </h3>
            </div>
            <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3]">
                  Sketch Campus Operations Team
                </p>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF]">
                  Official Host & Event Management Group
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {event.contactEmail && (
                  <a
                    href={`mailto:${event.contactEmail}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{event.contactEmail}</span>
                  </a>
                )}
                {event.contactPhone && (
                  <a
                    href={`tel:${event.contactPhone}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{event.contactPhone}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* REGISTRATION SECTION */}
        <section
          id="register"
          className="rounded-[24px] border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-6 sm:p-8 shadow-sm"
        >
          {/* State A: Closed Registration (never override active confirmation screen) */}
          {!(journeyStep === "confirmed" && registrationResult) && isRegistrationClosed ? (
            <div className="py-8 text-center space-y-4 max-w-md mx-auto">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F4F5F6] dark:bg-[#25292F] text-[#656B73] dark:text-[#9CA3AF] border border-[#E5E7EA] dark:border-[#30353A]">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3]">
                  Registration is Closed
                </h2>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                  Registrations for this experience are now officially closed. If you already hold a confirmed ticket pass, present your QR code at the desk on event day.
                </p>
              </div>
              {event.contactEmail && (
                <div className="pt-1">
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Inquiry for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] px-5 py-2.5 text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Contact Organizing Team</span>
                  </a>
                </div>
              )}
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#656B73] dark:text-[#8A9098]">
                Spot admissions will be evaluated at the desk on event day
              </p>
            </div>
          ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationFull ? (
            /* State B: Full / Sold Out */
            <div className="py-8 text-center space-y-4 max-w-md mx-auto">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F4F5F6] dark:bg-[#25292F] text-[#656B73] dark:text-[#9CA3AF] border border-[#E5E7EA] dark:border-[#30353A]">
                <Users className="h-5 w-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3]">
                  Event Capacity Reached
                </h2>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                  All {event.capacity} seats for {event.title} have been reserved. Registration is currently full.
                </p>
              </div>
              {event.contactEmail && (
                <div className="pt-1">
                  <a
                    href={`mailto:${event.contactEmail}?subject=${encodeURIComponent(`Waitlist Request for ${event.title}`)}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] px-5 py-2.5 text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Request Waitlist Admission</span>
                  </a>
                </div>
              )}
            </div>
          ) : !(journeyStep === "confirmed" && registrationResult) && isRegistrationUpcoming ? (
            /* State C: Upcoming / Draft */
            <div className="py-8 text-center space-y-3 max-w-md mx-auto">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F4F5F6] dark:bg-[#25292F] text-[#656B73] dark:text-[#9CA3AF] border border-[#E5E7EA] dark:border-[#30353A]">
                <Clock className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-bold text-[#17191C] dark:text-[#F1F2F3]">
                Registration Opening Soon
              </h2>
              <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                Official registration for {event.title} is scheduled to open shortly. Check back soon for updates.
              </p>
            </div>
          ) : journeyStep === "confirmed" && registrationResult ? (
            /* State D: Confirmed Entry Pass Screen */
            <div className="space-y-6">
              <div className="text-center space-y-2.5">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#25292F] dark:bg-[#E8EAED] text-white dark:text-[#111315] shadow-sm">
                  <Check className="h-7 w-7 stroke-[2.5]" />
                </div>
                <h2 className="text-2xl font-extrabold text-[#17191C] dark:text-[#F1F2F3]">
                  {Boolean(registrationResult.isMockPreview ?? isPreview)
                    ? "Preview Registration Recorded"
                    : "Registration Confirmed!"}
                </h2>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] max-w-md mx-auto leading-relaxed">
                  {Boolean(registrationResult.isMockPreview ?? isPreview)
                    ? "A simulated participant pass has been generated in Preview Mode for "
                    : "Your official participant event pass has been generated for "}
                  <strong className="text-[#17191C] dark:text-[#F1F2F3]">
                    {registrationResult.email}
                  </strong>
                  .
                </p>

                {Boolean(registrationResult.isMockPreview ?? isPreview) && (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200 max-w-md mx-auto text-center space-y-1">
                    <div className="font-bold uppercase tracking-wider text-[10px] text-amber-700 dark:text-amber-300">
                      Preview Mode • Local Non-Production Persistence
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      This registration was validated in local preview sandbox. Authoritative database persistence is enabled in production environment.
                    </p>
                  </div>
                )}

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F5F6] dark:bg-[#151719] border border-[#E5E7EA] dark:border-[#30353A] text-[11px] font-semibold text-[#656B73] dark:text-[#9CA3AF]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#17191C] dark:text-[#E8EAED]" />
                  <span>
                    {Boolean(registrationResult.isMockPreview ?? isPreview)
                      ? "Client Preview Credential • Valid for Terminal Simulation"
                      : "Verified Admission Credential"}
                  </span>
                </div>
              </div>

              {/* Admission Pass: Custom Design from Ticket Studio if assigned, otherwise Monochrome Luxury Pass Fallback */}
              {customTicketDesign ? (
                <div className="max-w-2xl mx-auto flex justify-center py-2 px-1 overflow-x-auto">
                  <UnifiedTicketCard
                    responsive={true}
                    design={customTicketDesign}
                    event={{
                      title: event.title,
                      category: event.category,
                      venue: event.venue,
                      venueMode: event.venueMode,
                      startDate: event.startDate,
                      endDate: event.endDate,
                      organizerName: "SKETCH",
                    }}
                    attendee={{
                      name: registrationResult.attendeeName,
                      email: registrationResult.email,
                      ticketNumber:
                        registrationResult.ticketNumber || registrationResult.registrationId,
                      teamName: registrationResult.teamName || null,
                      ticketStatus: "active",
                      attendanceStatus: "not_checked_in",
                    }}
                    qr={{
                      type: "static",
                      qrDataUrl: confirmationQrDataUrl,
                      isLoading: !confirmationQrDataUrl,
                    }}
                  />
                </div>
              ) : (
                <div
                  className="max-w-md mx-auto overflow-hidden rounded-3xl border border-[#2C3136] bg-[#111315] text-white shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] relative"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 15% 12%, rgba(226, 184, 87, 0.16) 0%, transparent 48%), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
                    backgroundSize: "100% 100%, 18px 18px",
                  }}
                >
                  <div className="absolute inset-[1px] rounded-[23px] ring-1 ring-inset ring-white/10 pointer-events-none" />

                  <div className="p-6 pb-5 relative z-10">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-extrabold tracking-[0.22em] uppercase text-white">
                          SKETCH
                        </span>
                        <span className="h-3.5 w-[1px] bg-white/20" />
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E2B857]">
                          {Boolean(registrationResult.isMockPreview ?? isPreview)
                            ? "PREVIEW"
                            : "CONFIRMED"}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] font-semibold tracking-wider text-white/80 bg-white/[0.06] px-2.5 py-1 rounded-md border border-white/10">
                        {registrationResult.ticketNumber || registrationResult.registrationId}
                      </span>
                    </div>

                    <div className="mt-5 space-y-1.5">
                      <h3 className="text-xl font-extrabold tracking-tight text-white leading-snug">
                        {event.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/75">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#E2B857]" />
                          {formatDate(event.startDate)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-[#E2B857]" />
                          {event.venue}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* QR Display Area */}
                  <div className="px-6 py-6 flex flex-col items-center justify-center bg-[#181B1E] border-y border-dashed border-white/15">
                    <div className="p-3 rounded-2xl bg-white shadow-sm">
                      {confirmationQrDataUrl ? (
                        <img
                          src={confirmationQrDataUrl}
                          alt="Admission QR Code"
                          className="w-40 h-40 object-contain"
                        />
                      ) : (
                        <div className="w-40 h-40 flex items-center justify-center text-xs font-medium text-[#656B73]">
                          Generating QR...
                        </div>
                      )}
                    </div>
                    <p className="mt-3 font-mono text-[10px] text-white/60 uppercase tracking-widest">
                      Present at Check-in Desk
                    </p>
                  </div>

                  {/* Bottom Stub */}
                  <div className="p-5 flex items-center justify-between gap-4 relative z-10">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-white/50">
                        Holder
                      </span>
                      <span className="text-sm font-bold text-white truncate block">
                        {registrationResult.attendeeName}
                      </span>
                    </div>
                    {registrationResult.teamName ? (
                      <div className="text-right min-w-0">
                        <span className="block text-[10px] uppercase tracking-wider text-white/50">
                          Team
                        </span>
                        <span className="text-xs font-bold text-[#E2B857] truncate block">
                          {registrationResult.teamName}
                        </span>
                      </div>
                    ) : (
                      <div className="text-right">
                        <span className="block text-[10px] uppercase tracking-wider text-white/50">
                          Status
                        </span>
                        <span className="text-xs font-bold text-emerald-400">
                          Confirmed
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Participants-Only WhatsApp Group (Revealed ONLY after confirmed registration) */}
              {unlockedCommunityLink && (
                <div className="max-w-md mx-auto rounded-2xl border border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/30 p-5 text-center space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    <MessageCircle className="h-3 w-3" />
                    <span>Participants-Only Group</span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                      Join the Official Event WhatsApp Group
                    </h3>
                    <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80 leading-relaxed">
                      Receive live schedule announcements, room updates, and organizer alerts exclusively for confirmed attendees.
                    </p>
                  </div>
                  <a
                    href={unlockedCommunityLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 text-xs font-bold transition-colors shadow-sm"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Join WhatsApp Group</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              {/* Register Another Student (only when shared email is enabled for this event) */}
              {Boolean(event.allowSharedEmail || (event.registrationForm as any)?.allowSharedEmail) && (
              <div className="max-w-md mx-auto rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-5 text-center space-y-2.5">
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#17191C] dark:text-[#F1F2F3]">
                  <Users className="h-4 w-4" />
                  <span>Need to register another student under the same email?</span>
                </div>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                  You can register additional students using{" "}
                  <strong className="text-[#17191C] dark:text-[#F1F2F3]">
                    {registrationResult.email}
                  </strong>
                  . Each student receives their own unique ticket pass.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const retainedEmail = registrationResult.email;
                    clearRegistrationDraft(event.id, event.slug);
                    setFormValues({
                      email: retainedEmail,
                      leader_email: retainedEmail,
                    });
                    setErrors({});
                    setRegistrationResult(null);
                    setDuplicateRecord(null);
                    setJourneyStep("form");
                    window.scrollTo({ top: 350, behavior: "smooth" });
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] px-5 py-2 text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                >
                  Register Another Student
                </button>
              </div>
              )}

              {/* Action Buttons */}
              <div className="max-w-md mx-auto space-y-3 pt-1">
                {registrationResult.liveTicketUrl && (
                  <Link
                    href={registrationResult.liveTicketUrl.replace(/^https?:\/\/[^/]+/, "")}
                    className="w-full min-h-[44px] py-3 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] font-semibold text-sm hover:bg-[#25292F] dark:hover:bg-white transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    <Ticket className="h-4 w-4" />
                    <span>View Verified Admission Pass</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadPassSvg}
                    className="flex-1 min-h-[44px] py-2.5 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] text-[#17191C] dark:text-[#F1F2F3] font-semibold text-xs hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download SVG</span>
                  </button>
                  {!isRegistrationFull && (
                    <button
                      type="button"
                      onClick={() => {
                        clearRegistrationDraft(event.id, event.slug);
                        setJourneyStep("form");
                        setFormValues({});
                        setErrors({});
                        setExtraMemberCount(minExtraMembers);
                        setRegistrationResult(null);
                      }}
                      className="flex-1 min-h-[44px] py-2.5 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] text-[#17191C] dark:text-[#F1F2F3] font-semibold text-xs hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors"
                    >
                      Register Another
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : journeyStep === "review" ? (
            /* State E: Dynamic Review Step */
            <div className="space-y-6 max-w-2xl mx-auto">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Step 2 of 2
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                    Admission Summary
                  </span>
                </div>
                <h2 className="text-2xl font-extrabold text-[#17191C] dark:text-[#F1F2F3]">
                  Review Your Details
                </h2>
                <p className="text-xs text-[#656B73] dark:text-[#9CA3AF]">
                  Please verify your information before generating your official verified pass.
                </p>
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-4 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#656B73] dark:text-[#9CA3AF] font-medium">
                    Selected Experience:
                  </span>
                  <strong className="text-[#17191C] dark:text-[#F1F2F3] text-right">
                    {event.title}
                  </strong>
                </div>

                {formSchema.sections.map((section) => {
                  const visibleFields = section.fields.filter(
                    (f) => f.type !== "info" && isFieldVisible(f, formValues)
                  );
                  if (visibleFields.length === 0) return null;

                  return (
                    <div
                      key={section.id}
                      className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-5 space-y-3 text-xs"
                    >
                      <h3 className="font-bold text-[#17191C] dark:text-[#F1F2F3] border-b border-[#E5E7EA] dark:border-[#262A2E] pb-2 text-[13px]">
                        {section.title}
                      </h3>
                      <div className="space-y-2">
                        {visibleFields.map((field) => {
                          const val = formValues[field.id];
                          let displayVal = "—";
                          if (val !== undefined && val !== null && val !== "") {
                            if (Array.isArray(val)) {
                              displayVal = val.join(", ");
                            } else if (typeof val === "boolean") {
                              displayVal = val ? "Yes" : "No";
                            } else {
                              displayVal = String(val);
                            }
                          }

                          return (
                            <div
                              key={field.id}
                              className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#E5E7EA]/60 dark:border-[#262A2E]/60 gap-1"
                            >
                              <span className="text-[#656B73] dark:text-[#9CA3AF] shrink-0 font-medium sm:max-w-[45%]">
                                {field.label}:
                              </span>
                              <span className="text-[#17191C] dark:text-[#F1F2F3] font-semibold sm:text-right break-words">
                                {displayVal}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Dynamic Team Members Roster Summary in Review Step */}
                {needsDynamicTeamRoster && (() => {
                  const enteredMembers = Array.from({ length: extraMemberCount }, (_, idx) => {
                    const i = idx + 1;
                    return {
                      index: i + 1,
                      name: String(formValues[`member_${i}_name`] || "").trim(),
                      email: String(formValues[`member_${i}_email`] || "").trim(),
                    };
                  }).filter((m) => m.name || m.email);

                  if (enteredMembers.length === 0) return null;

                  return (
                    <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-5 space-y-3 text-xs">
                      <h3 className="font-bold text-[#17191C] dark:text-[#F1F2F3] border-b border-[#E5E7EA] dark:border-[#262A2E] pb-2 text-[13px]">
                        Team Members Roster ({enteredMembers.length})
                      </h3>
                      <div className="space-y-2">
                        {enteredMembers.map((m) => (
                          <div
                            key={`rev-member-${m.index}`}
                            className="flex flex-col sm:flex-row sm:justify-between py-1 border-b border-[#E5E7EA]/60 dark:border-[#262A2E]/60 gap-1"
                          >
                            <span className="text-[#656B73] dark:text-[#9CA3AF] shrink-0 font-medium">
                              Team Member #{m.index}:
                            </span>
                            <span className="text-[#17191C] dark:text-[#F1F2F3] font-semibold sm:text-right break-words">
                              {m.name || "—"} {m.email ? `(${m.email})` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {duplicateRecord ? (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-1">
                      <p className="font-bold text-sm">Already Registered</p>
                      <p className="leading-relaxed">
                        An active registration already exists for{" "}
                        <strong>{duplicateRecord.email}</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRegistrationResult({
                        ...duplicateRecord,
                        isExisting: true,
                        isMockPreview: false,
                      });
                      setJourneyStep("confirmed");
                      window.scrollTo({ top: 350, behavior: "smooth" });
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-5 py-2 transition-colors"
                  >
                    <Ticket className="h-4 w-4" />
                    <span>View Existing Pass &rarr;</span>
                  </button>
                </div>
              ) : submissionError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-3"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <div className="space-y-1">
                    <p className="font-bold">Registration Issue</p>
                    <p>{submissionError}</p>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSubmissionError(null);
                    setDuplicateRecord(null);
                    setJourneyStep("form");
                  }}
                  className="min-h-[44px] py-2.5 px-6 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] text-[#17191C] dark:text-[#F1F2F3] font-semibold text-xs hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Edit Information</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || Boolean(duplicateRecord)}
                  onClick={handleFinalSubmit}
                  className="flex-1 min-h-[44px] py-3 px-6 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] font-semibold text-sm hover:bg-[#25292F] dark:hover:bg-white disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  {isSubmitting ? (
                    <span>Issuing Official Pass...</span>
                  ) : (
                    <>
                      <span>Confirm & Claim Pass</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* State F: Main Form Screen */
            <div className="space-y-6">
              <div className="space-y-1.5 border-b border-[#E5E7EA] dark:border-[#30353A] pb-5">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    Step 1 of 2
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#656B73] dark:text-[#9CA3AF]">
                    Official Entry
                  </span>
                </div>
                <h2 className="text-2xl font-extrabold text-[#17191C] dark:text-[#F1F2F3]">
                  {event.hasTeams ? "Register Your Team" : "Claim Your Pass"}
                </h2>
                <p className="text-xs sm:text-sm text-[#656B73] dark:text-[#9CA3AF] leading-relaxed">
                  Direct registration for student creators. Fill in the fields below to generate your official admission QR pass.
                </p>
              </div>

              {draftRestored && (
                <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F4F5F6] dark:bg-[#151719] p-3 sm:p-4 flex items-center justify-between gap-3 text-xs font-medium text-[#17191C] dark:text-[#F1F2F3]">
                  <span>Draft restored from your previous session.</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRegistrationDraft(event.id, event.slug);
                      setFormValues({});
                      setDraftRestored(false);
                    }}
                    className="min-h-[44px] px-4 py-1.5 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-xs font-semibold hover:bg-[#E5E7EA]/50 dark:hover:bg-[#25292F] transition-colors shrink-0"
                  >
                    Start Fresh
                  </button>
                </div>
              )}

              <form onSubmit={handleProceedToReview} noValidate className="space-y-6">
                <DynamicFormRenderer
                  schema={formSchema}
                  values={formValues}
                  onChange={handleFieldChange}
                  errors={errors}
                  variant="default"
                />

                {needsDynamicTeamRoster && (
                  <div className="rounded-2xl border border-[#E5E7EA] dark:border-[#30353A] bg-[#F9FAFB] dark:bg-[#151719] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EA] dark:border-[#262A2E] pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#17191C] dark:text-[#F1F2F3]">
                          Team Members Roster
                        </h3>
                        <p className="text-[11px] text-[#656B73] dark:text-[#9CA3AF]">
                          Add {minExtraMembers === maxExtraMembers ? `${minExtraMembers}` : `${minExtraMembers}–${maxExtraMembers}`} additional team {maxExtraMembers === 1 ? "member" : "members"} alongside the Team Captain.
                        </p>
                      </div>
                      {extraMemberCount < maxExtraMembers && (
                        <button
                          type="button"
                          onClick={() => setExtraMemberCount((c) => Math.min(maxExtraMembers, c + 1))}
                          className="min-h-[44px] px-3.5 py-2 rounded-full border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3] hover:bg-[#F4F5F6] dark:hover:bg-[#25292F] transition-colors shrink-0"
                        >
                          + Add Team Member
                        </button>
                      )}
                    </div>

                    <div className="space-y-4">
                      {Array.from({ length: extraMemberCount }, (_, idx) => {
                        const i = idx + 1;
                        const isRequired = i <= minExtraMembers;
                        return (
                          <div
                            key={i}
                            className="rounded-xl border border-[#E5E7EA] dark:border-[#2C3136] bg-white dark:bg-[#1B1E21] p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-[#17191C] dark:text-[#F1F2F3]">
                                Team Member #{i + 1} {isRequired ? <span className="text-rose-500">*</span> : "(Optional)"}
                              </span>
                              {!isRequired && i === extraMemberCount && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleFieldChange(`member_${i}_name`, "");
                                    handleFieldChange(`member_${i}_email`, "");
                                    handleFieldChange(`member_${i}_phone`, "");
                                    handleFieldChange(`member_${i}_dept`, "");
                                    setExtraMemberCount((c) => Math.max(minExtraMembers, c - 1));
                                  }}
                                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline px-2 py-1"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label
                                  htmlFor={`member_${i}_name`}
                                  className="block text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3]"
                                >
                                  Full Name {isRequired && <span className="text-rose-500">*</span>}
                                </label>
                                <input
                                  id={`member_${i}_name`}
                                  type="text"
                                  value={String(formValues[`member_${i}_name`] || "")}
                                  onChange={(e) => handleFieldChange(`member_${i}_name`, e.target.value)}
                                  placeholder={`Member ${i + 1} full name`}
                                  className="w-full h-11 rounded-xl border border-[#D0D5DD] dark:border-[#343A42] bg-white dark:bg-[#121417] px-3.5 text-sm text-[#17191C] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none hover:border-[#98A2B3] focus:border-[#17191C] dark:focus:border-[#F3F4F6] focus:ring-2 focus:ring-[#17191C]/10 dark:focus:ring-white/10 transition-all"
                                />
                                {errors[`member_${i}_name`] && (
                                  <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                                    {errors[`member_${i}_name`]}
                                  </p>
                                )}
                              </div>
                              <div className="space-y-1">
                                <label
                                  htmlFor={`member_${i}_email`}
                                  className="block text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3]"
                                >
                                  Email Address {isRequired && <span className="text-rose-500">*</span>}
                                </label>
                                <input
                                  id={`member_${i}_email`}
                                  type="email"
                                  value={String(formValues[`member_${i}_email`] || "")}
                                  onChange={(e) => handleFieldChange(`member_${i}_email`, e.target.value)}
                                  placeholder={`member${i + 1}@example.com`}
                                  className="w-full h-11 rounded-xl border border-[#D0D5DD] dark:border-[#343A42] bg-white dark:bg-[#121417] px-3.5 text-sm text-[#17191C] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)] outline-none hover:border-[#98A2B3] focus:border-[#17191C] dark:focus:border-[#F3F4F6] focus:ring-2 focus:ring-[#17191C]/10 dark:focus:ring-white/10 transition-all"
                                />
                                {errors[`member_${i}_email`] && (
                                  <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400">
                                    {errors[`member_${i}_email`]}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 space-y-3">
                  <button
                    type="submit"
                    className="w-full min-h-[44px] py-3.5 px-8 rounded-full bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] font-semibold text-sm hover:bg-[#25292F] dark:hover:bg-white transition-colors flex items-center justify-center gap-2 shadow-sm"
                  >
                    <span>Review Registration & Claim Pass</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <div className="flex items-center justify-center gap-2 text-xs text-[#656B73] dark:text-[#9CA3AF]">
                    <ShieldCheck className="h-4 w-4 text-[#17191C] dark:text-[#E8EAED] shrink-0" />
                    <span>Instant verified admission. Scannable QR pass sent directly to your email.</span>
                  </div>
                </div>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
