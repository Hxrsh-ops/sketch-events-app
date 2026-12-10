"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  QrCode,
  Search,
  CheckCircle2,
  AlertCircle,
  Camera,
  RotateCcw,
  Clock,
  UserCheck,
  Users,
  ShieldCheck,
  ChevronRight,
  Eye,
  Undo2,
  Sparkles,
  VideoOff,
  Flashlight,
  ExternalLink,
  Building2,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Check,
  RefreshCw,
  Plus,
  Loader2,
  XCircle,
  BarChart3,
  FileText,
  ScanLine,
} from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  MemphisHeroBanner,
  MemphisCard,
  MemphisFilterPill,
  KpiMetricCard,
} from "@/components/theme/memphis-ui";
import { SlideOver } from "@/components/ui/slide-over";
import { ParticipantQrCode } from "@/components/ticket/participant-qr-code";
import {
  getStoredEvents,
  getAllParticipants,
  updateParticipantAttendance,
  getStoredCheckInLog,
  saveCheckInLog,
  CheckInLogEntry,
  INITIAL_CHECKIN_LOG,
} from "@/lib/registration-store";
import { MOCK_EVENTS, MOCK_PARTICIPANTS } from "@/lib/mock-data";
import { Participant, EventItem } from "@/types";
import { toggleAttendanceAction } from "@/app/actions/participant-actions";
import { verifyRotatingQrAction, getLiveTicketAction } from "@/app/actions/ticket-actions";
import { isPreviewMode } from "@/lib/env";

interface ScanOutcome {
  status: "idle" | "accepted" | "already_checked_in" | "not_found";
  message: string;
  participant?: Participant;
  method?: "camera" | "manual" | "simulation";
  timestamp?: string;
}

interface AttendanceClientProps {
  initialEvents: EventItem[];
  initialParticipants: Participant[];
  initialError?: string | null;
  isPreview: boolean;
}

function playDeskBeep(type: "success" | "error" | "warning") {
  if (typeof window === "undefined") return;
  const isAudioEnabled = localStorage.getItem("sketch_attendance_audio") !== "false";
  if (!isAudioEnabled) return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "success") {
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else if (type === "warning") {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } else {
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {
    // Audio tone suppressed
  }
}

export default function AttendanceClient({
  initialEvents,
  initialParticipants,
  initialError = null,
  isPreview,
}: AttendanceClientProps) {
  const allowSimulation = Boolean(isPreview) && isPreviewMode();
  const [events, setEvents] = useState<EventItem[]>(
    initialEvents.length > 0 ? initialEvents : (isPreview ? MOCK_EVENTS : [])
  );
  const [selectedEventId, setSelectedEventId] = useState(
    initialEvents[0]?.id || (isPreview ? MOCK_EVENTS[0]?.id : "") || ""
  );
  const [error] = useState<string | null>(initialError);
  const [participants, setParticipants] = useState<Participant[]>(
    initialParticipants.length > 0 ? initialParticipants : (isPreview ? MOCK_PARTICIPANTS : [])
  );
  const [manualQuery, setManualQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [inspectorParticipant, setInspectorParticipant] = useState<Participant | null>(null);
  const [checkInLog, setCheckInLog] = useState<CheckInLogEntry[]>(
    isPreview ? INITIAL_CHECKIN_LOG : []
  );

  useEffect(() => {
    // In preview mode or client updates, synchronize preview store
    if (isPreview) {
      setEvents(getStoredEvents());
      setParticipants(getAllParticipants());
      setCheckInLog(getStoredCheckInLog());

      const handleUpdate = () => {
        setEvents(getStoredEvents());
        setParticipants(getAllParticipants());
        setCheckInLog(getStoredCheckInLog());
      };
      window.addEventListener("sketch_store_updated", handleUpdate);
      return () => window.removeEventListener("sketch_store_updated", handleUpdate);
    }
  }, [isPreview]);

  // Camera stream state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [isScanningActive, setIsScanningActive] = useState(false);
  const [isVerifyingQr, setIsVerifyingQr] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<number | null>(null);
  const isVerifyingRef = useRef(false);
  const lastScannedRef = useRef<{ code: string; at: number } | null>(null);

  const [scanOutcome, setScanOutcome] = useState<ScanOutcome>({
    status: "idle",
    message: "Ready to scan. Align participant QR pass or search by registration ID.",
  });

  const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0] || null;

  // Stop camera tracks helper
  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (scanIntervalRef.current) {
      window.clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setIsCameraActive(false);
    setIsScanningActive(false);
    setTorchEnabled(false);
  }, []);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Enumerate video devices
  const enumerateCameras = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === "videoinput");
        setAvailableDevices(videoInputs);
        if (videoInputs.length > 0 && !selectedDeviceId) {
          // Prefer back/environment camera if present
          const backCam = videoInputs.find(
            (d) =>
              d.label.toLowerCase().includes("back") ||
              d.label.toLowerCase().includes("environment") ||
              d.label.toLowerCase().includes("rear")
          );
          setSelectedDeviceId(backCam ? backCam.deviceId : videoInputs[0].deviceId);
        }
      }
    } catch {
      // Ignored if permissions not granted yet
    }
  };

  // Start Camera Stream
  const startCamera = async (deviceId?: string) => {
    setCameraError(null);
    stopCameraStream();

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setCameraError(
        "Camera access requires HTTPS on mobile. Open the ngrok HTTPS URL instead of http://192.168.x.x."
      );
      return;
    }

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported by your current browser context.");
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setIsCameraActive(true);
      setIsScanningActive(true);
      await enumerateCameras();

      // Check torch capability
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities = videoTrack.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(capabilities?.torch));
      }

      // Start barcode detection loop if native BarcodeDetector is available
      if (typeof window !== "undefined" && "BarcodeDetector" in window) {
        try {
          // @ts-expect-error - BarcodeDetector might not be in standard TypeScript lib
          const barcodeDetector = new window.BarcodeDetector({ formats: ["qr_code", "code_128", "ean_13"] });
          scanIntervalRef.current = window.setInterval(async () => {
            if (isVerifyingRef.current) return;
            if (videoRef.current && videoRef.current.readyState >= 2) {
              try {
                const barcodes = await barcodeDetector.detect(videoRef.current);
                if (barcodes.length > 0 && !isVerifyingRef.current) {
                  const rawValue = barcodes[0].rawValue;
                  handleCodeDetected(rawValue, "camera");
                }
              } catch {
                // Ignore frame read failures
              }
            }
          }, 600);
        } catch {
          // BarcodeDetector setup skipped
        }
      }
    } catch (err: unknown) {
      const error = err as Error;
      setIsCameraActive(false);
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        setCameraError("Camera permission was denied. Please allow camera access in your browser settings or use manual lookup.");
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        setCameraError("No camera input device was found on this workstation.");
      } else {
        setCameraError(error.message || "Failed to initialize camera video stream.");
      }
    }
  };

  // Toggle Torch/Flashlight
  const toggleTorch = async () => {
    if (!streamRef.current || !torchSupported) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track) {
      try {
        const nextState = !torchEnabled;
        // @ts-expect-error - applyConstraints with torch
        await track.applyConstraints({ advanced: [{ torch: nextState }] });
        setTorchEnabled(nextState);
      } catch {
        // Torch toggle failed
      }
    }
  };

  // Switch active camera
  const handleDeviceChange = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (isCameraActive) {
      startCamera(deviceId);
    }
  };

  // Core Check-in Execution Logic with authoritative Server Action
  const handleCodeDetected = async (
    code: string,
    method: "camera" | "manual" | "simulation" = "manual"
  ) => {
    const trimmedCode = code.trim();
    if (!trimmedCode || isVerifyingRef.current) return;
    if (method === "simulation" && !allowSimulation) {
      return;
    }

    if (
      method === "camera" &&
      lastScannedRef.current &&
      lastScannedRef.current.code === trimmedCode &&
      Date.now() - lastScannedRef.current.at < 3000
    ) {
      return;
    }

    isVerifyingRef.current = true;
    lastScannedRef.current = { code: trimmedCode, at: Date.now() };
    setIsVerifyingQr(true);
    try {

    // 1. Check if scanned code is a Rotating Live QR Pass (format: <serializedPayload>.<signature>)
    const isRotatingToken =
      trimmedCode.includes(".") &&
      trimmedCode.split(".").length === 2 &&
      trimmedCode.length > 30;

    if (isRotatingToken) {
      const qrRes = await verifyRotatingQrAction({
        token: trimmedCode,
        eventId: selectedEventId,
        method: method === "simulation" ? "camera" : method,
      });

      if (!qrRes.success) {
        if (qrRes.error === "ALREADY_CHECKED_IN") {
          playDeskBeep("warning");
          setScanOutcome({
            status: "already_checked_in",
            message: qrRes.message || "Ticket has already been used for check-in.",
            method,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          });
        } else {
          playDeskBeep("error");
          setScanOutcome({
            status: "not_found",
            message: qrRes.message || "Invalid or unverified QR token.",
            method,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          });
        }
        return;
      }

      // Successful rotating QR pass verification
      playDeskBeep("success");
      if (
        typeof window !== "undefined" &&
        localStorage.getItem("sketch_attendance_auto_advance") === "false" &&
        method === "camera"
      ) {
        stopCameraStream();
      }

      const attendeeName = qrRes.data?.attendeeName || "Attendee";
      const ticketNumber = qrRes.data?.ticketNumber || "";
      const nowIso = qrRes.data?.checkedInAt || new Date().toISOString();

      // Find matching participant in state to update local roster
      const matched = participants.find(
        (p) =>
          p.eventId === selectedEventId &&
          (p.registrationId.toLowerCase() === ticketNumber.toLowerCase() ||
            p.name.toLowerCase() === attendeeName.toLowerCase())
      );

      if (matched) {
        updateParticipantAttendance(matched.id, "checked_in");
        const updatedParticipant: Participant = {
          ...matched,
          attendanceStatus: "checked_in",
          checkedInAt: nowIso,
        };
        setParticipants((prev) =>
          prev.map((p) => (p.id === matched.id ? updatedParticipant : p))
        );
        setScanOutcome({
          status: "accepted",
          message: `Access Granted! Rotating live QR pass verified for ${attendeeName}.`,
          participant: updatedParticipant,
          method,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
      } else {
        setScanOutcome({
          status: "accepted",
          message: `Access Granted! Rotating live QR pass verified for ${attendeeName} (${ticketNumber}).`,
          method,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
      }

      // Add audit log entry
      const newLogEntry: CheckInLogEntry = {
        id: `log-${Date.now()}`,
        participantId: matched?.id || ticketNumber,
        participantName: attendeeName,
        registrationId: ticketNumber,
        eventId: selectedEventId,
        timestamp: "Just now",
        method,
      };
      setCheckInLog((prev) => {
        const updated = [newLogEntry, ...prev.slice(0, 19)];
        saveCheckInLog(updated);
        return updated;
      });
      return;
    }

    // 2. Standard identifier / badge / static QR lookup (Registration ID, Ticket Number, QR Credential ID, Email, Name, or Live Pass URL)
    let cleanCode = trimmedCode.toLowerCase();
    let resolvedTicketNumber = "";

    // If scanned value is a full URL (e.g. from camera scanning ticket link https://.../tickets/tkt_pass_...)
    if (cleanCode.includes("/tickets/")) {
      const parts = cleanCode.split("/tickets/");
      cleanCode = parts[parts.length - 1].split("?")[0].toLowerCase();
    }

    // If scanned code is a ticket bearer token, resolve authoritative ticket data from server
    if (cleanCode.startsWith("tkt_pass_")) {
      try {
        const liveRes = await getLiveTicketAction(cleanCode);
        if (liveRes.success && liveRes.data?.ticketNumber) {
          resolvedTicketNumber = liveRes.data.ticketNumber.toLowerCase();
        }
      } catch {
        // Fallback to local roster matching
      }
    }

    // Find participant matching registration ID, ticketNumber, email, qrCredentialId, name, or cross-matching TKT-/REG- prefixes
    const found = participants.find(
      (p) =>
        p.eventId === selectedEventId &&
        (p.registrationId.toLowerCase() === cleanCode ||
          (p.ticketNumber && p.ticketNumber.toLowerCase() === cleanCode) ||
          p.registrationId.toLowerCase() === cleanCode.replace(/^tkt-/, "reg-") ||
          (p.ticketNumber && p.ticketNumber.toLowerCase() === cleanCode.replace(/^reg-/, "tkt-")) ||
          (resolvedTicketNumber && (
            (p.ticketNumber && p.ticketNumber.toLowerCase() === resolvedTicketNumber) ||
            p.registrationId.toLowerCase() === resolvedTicketNumber.replace(/^tkt-/, "reg-")
          )) ||
          p.qrCredentialId.toLowerCase() === cleanCode ||
          p.email.toLowerCase() === cleanCode ||
          p.name.toLowerCase() === cleanCode)
    );

    // If not found in current event, check if registered for a different event
    if (!found) {
      playDeskBeep("error");
      const otherEventMatch = participants.find(
        (p) =>
          p.registrationId.toLowerCase() === cleanCode ||
          (p.ticketNumber && p.ticketNumber.toLowerCase() === cleanCode) ||
          p.registrationId.toLowerCase() === cleanCode.replace(/^tkt-/, "reg-") ||
          (resolvedTicketNumber && (
            (p.ticketNumber && p.ticketNumber.toLowerCase() === resolvedTicketNumber) ||
            p.registrationId.toLowerCase() === resolvedTicketNumber.replace(/^tkt-/, "reg-")
          )) ||
          p.email.toLowerCase() === cleanCode ||
          p.qrCredentialId.toLowerCase() === cleanCode
      );

      if (otherEventMatch) {
        setScanOutcome({
          status: "not_found",
          message: `Pass belongs to "${otherEventMatch.eventTitle}", not "${selectedEvent?.title || "the selected event"}". Switch event selector to check in.`,
          method,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
      } else {
        setScanOutcome({
          status: "not_found",
          message: `No participant matching "${code}" was found for ${selectedEvent?.title || "the selected event"}.`,
          method,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
      }
      return;
    }

    // Already checked in
    if (found.attendanceStatus === "checked_in") {
      playDeskBeep("warning");
      setScanOutcome({
        status: "already_checked_in",
        message: `Already checked in at ${found.checkedInAt ? new Date(found.checkedInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "earlier today"}. Entry already validated.`,
        participant: found,
        method,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
      return;
    }

    // Call authoritative Server Action
    const res = await toggleAttendanceAction({
      registrationIdOrUid: found.registrationId || found.id,
      eventId: selectedEventId,
      targetStatus: "checked_in",
    });

    if (!res.success) {
      playDeskBeep("error");
      setScanOutcome({
        status: "not_found",
        message: res.message || "Failed to validate check-in.",
        method,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });
      return;
    }

    // Success check-in
    playDeskBeep("success");
    if (
      typeof window !== "undefined" &&
      localStorage.getItem("sketch_attendance_auto_advance") === "false" &&
      method === "camera"
    ) {
      stopCameraStream();
    }

    const nowIso = res.data?.checkedInAt || new Date().toISOString();
    updateParticipantAttendance(found.id, "checked_in");

    const updatedFound: Participant = {
      ...found,
      attendanceStatus: "checked_in",
      checkedInAt: nowIso,
    };

    setParticipants((prev) =>
      prev.map((p) => (p.id === found.id ? updatedFound : p))
    );

    setScanOutcome({
      status: "accepted",
      message: `Access Granted! Participant verified for ${selectedEvent?.title || "event"}.`,
      participant: updatedFound,
      method,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });

    // Add entry to audit log
    const newLogEntry: CheckInLogEntry = {
      id: `log-${Date.now()}`,
      participantId: found.id,
      participantName: found.name,
      registrationId: found.registrationId,
      eventId: selectedEventId,
      timestamp: "Just now",
      method,
    };
      setCheckInLog((prev) => {
        const updated = [newLogEntry, ...prev.slice(0, 19)];
        saveCheckInLog(updated);
        return updated;
      });
    } finally {
      isVerifyingRef.current = false;
      setIsVerifyingQr(false);
    }
  };

  // Manual search submit
  const handleManualSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    handleCodeDetected(manualQuery, "manual");
  };

  // Toggle individual check-in directly from table or inspector
  const toggleParticipantCheckIn = async (participant: Participant) => {
    const isCheckedIn = participant.attendanceStatus === "checked_in";
    const nextStatus = isCheckedIn ? ("not_checked_in" as const) : ("checked_in" as const);
    const nowIso = nextStatus === "checked_in" ? new Date().toISOString() : undefined;

    // Optimistic local state update
    updateParticipantAttendance(participant.id, nextStatus);
    setParticipants((prev) =>
      prev.map((p) => (p.id === participant.id ? { ...p, attendanceStatus: nextStatus, checkedInAt: nowIso } : p))
    );

    if (inspectorParticipant && inspectorParticipant.id === participant.id) {
      setInspectorParticipant({
        ...inspectorParticipant,
        attendanceStatus: nextStatus,
        checkedInAt: nowIso,
      });
    }

    const res = await toggleAttendanceAction({
      registrationIdOrUid: participant.registrationId || participant.id,
      eventId: selectedEventId,
      targetStatus: nextStatus,
    });

    if (!res.success) {
      // Revert optimistic update
      updateParticipantAttendance(participant.id, participant.attendanceStatus);
      setParticipants((prev) =>
        prev.map((p) => (p.id === participant.id ? participant : p))
      );
      if (inspectorParticipant && inspectorParticipant.id === participant.id) {
        setInspectorParticipant(participant);
      }
      alert(res.message || "Failed to update attendance.");
      return;
    }

    if (nextStatus === "checked_in") {
      setScanOutcome({
        status: "accepted",
        message: `Verified and checked in via manual roster.`,
        participant: { ...participant, attendanceStatus: nextStatus, checkedInAt: nowIso },
        method: "manual",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });

      const newLogEntry: CheckInLogEntry = {
        id: `log-${Date.now()}`,
        participantId: participant.id,
        participantName: participant.name,
        registrationId: participant.registrationId,
        eventId: selectedEventId,
        timestamp: "Just now",
        method: "manual",
      };
      setCheckInLog((prev) => {
        const updated = [newLogEntry, ...prev.slice(0, 19)];
        saveCheckInLog(updated);
        return updated;
      });
    } else {
      setScanOutcome({
        status: "idle",
        message: `Check-in cancelled for ${participant.name}.`,
      });
      setCheckInLog((prev) => {
        const updated = prev.filter((item) => item.participantId !== participant.id);
        saveCheckInLog(updated);
        return updated;
      });
    }
  };

  // Undo check-in from audit log
  const handleUndoCheckIn = async (participantId: string) => {
    updateParticipantAttendance(participantId, "not_checked_in");
    setParticipants((prev) =>
      prev.map((p) => (p.id === participantId ? { ...p, attendanceStatus: "not_checked_in", checkedInAt: undefined } : p))
    );
    setCheckInLog((prev) => {
      const updated = prev.filter((item) => item.participantId !== participantId);
      saveCheckInLog(updated);
      return updated;
    });

    await toggleAttendanceAction({
      registrationIdOrUid: participantId,
      eventId: selectedEventId,
      targetStatus: "not_checked_in",
    });

    if (scanOutcome.participant?.id === participantId) {
      setScanOutcome({
        status: "idle",
        message: "Check-in was reverted successfully.",
      });
    }
  };

  // Filtered participants for current event & search & tabs
  const eventParticipants = participants.filter((p) => p.eventId === selectedEventId);
  const totalEligible = eventParticipants.length;
  const checkedInCount = eventParticipants.filter((p) => p.attendanceStatus === "checked_in").length;
  const remainingCount = totalEligible - checkedInCount;
  const attendanceRate = totalEligible > 0 ? Math.round((checkedInCount / totalEligible) * 100) : 0;

  const filteredRoster = eventParticipants.filter((p) => {
    const matchesQuery =
      p.name.toLowerCase().includes(manualQuery.toLowerCase()) ||
      p.registrationId.toLowerCase().includes(manualQuery.toLowerCase()) ||
      p.email.toLowerCase().includes(manualQuery.toLowerCase()) ||
      (p.teamName && p.teamName.toLowerCase().includes(manualQuery.toLowerCase())) ||
      (p.department && p.department.toLowerCase().includes(manualQuery.toLowerCase()));

    if (!matchesQuery) return false;
    if (activeTab === "pending") return p.attendanceStatus === "not_checked_in";
    if (activeTab === "checked_in") return p.attendanceStatus === "checked_in";
    return true;
  });

  const eventOptions = events.length > 0
    ? events.map((e) => ({
        value: e.id,
        label: `${e.title} (${e.category})`,
      }))
    : [{ value: "", label: "No events available" }];

  const cameraOptions =
    availableDevices.length > 0
      ? availableDevices.map((d, index) => ({
          value: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
        }))
      : [{ value: "default", label: "Default System Camera" }];

  return (
    <div className="flex flex-col space-y-5 pb-12 text-[#172033]">
      {/* Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        title="Attendance Desk"
        description="Scan attendee QR passes and manage manual check-ins at the venue desk."
        badge={
          isPreview ? (
            <Badge variant="outline" className="text-[10px] uppercase tracking-wider font-bold bg-[#FFFDF7] border-[#172033]/20 text-[#172033]">
              Preview
            </Badge>
          ) : undefined
        }
        action={
          <div className="w-full sm:w-72">
            <label className="block text-[10.5px] font-black uppercase tracking-[0.08em] text-[#172033] mb-1.5">
              Active Event Scope
            </label>
            <CustomSelect
              options={eventOptions}
              value={selectedEventId}
              disabled={events.length === 0}
              className="bg-[#FFFDF7] border-[#DDD6C5] text-[#172033] font-bold rounded-xl"
              onChange={(val) => {
                setSelectedEventId(val);
                setScanOutcome({
                  status: "idle",
                  message: "Switched event scope. Ready to scan or search attendees.",
                });
              }}
            />
          </div>
        }
      />

      {/* Production Database Error Banner (Never silently hides) */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F04438]/40 bg-[#FFF5F5] p-5 text-[#7A271A]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-[#F04438] shrink-0 mt-0.5" />
            <div className="flex-1 text-xs space-y-1">
              <h3 className="font-bold text-sm text-[#172033]">Database Connection Error</h3>
              <p>
                Unable to load live attendance records from the persistent database:{" "}
                <code className="bg-[#FEE4E2] px-1.5 py-0.5 rounded font-mono">{error}</code>
              </p>
              <p className="text-[11px] opacity-80 pt-1">
                Notice: Mock attendance data is strictly not substituted in production to preserve data integrity.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.location.reload()}
              className="rounded-full text-xs font-semibold gap-1.5 bg-[#FFFDF7] border-[#DDD6C5] text-[#172033]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </Button>
          </div>
        </div>
      )}

      {/* Empty State Banner when no events exist and no error */}
      {!error && events.length === 0 && (
        <MemphisCard className="p-8 text-center border-dashed space-y-3">
          <Users className="mx-auto h-8 w-8 text-[#5C6475] opacity-60" />
          <h3 className="text-sm font-bold text-[#172033]">No Active Events Found</h3>
          <p className="text-xs text-[#5C6475] max-w-md mx-auto">
            Attendance check-in requires at least one active event. Create an event to begin check-in operations.
          </p>
          <Link
            href="/events/new"
            className={cn(
              buttonVariants({ variant: "charcoal", size: "sm" }),
              "rounded-full text-xs font-semibold mt-2 gap-1.5 bg-[#172033] text-[#FFFDF7]"
            )}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Event</span>
          </Link>
        </MemphisCard>
      )}

      {/* Operational Attendance Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiMetricCard
          label="Total Expected"
          value={totalEligible}
          subtitle={selectedEvent ? `Registered • ${selectedEvent.title}` : "No event selected"}
          icon={Users}
          tone="lavender"
        />
        <KpiMetricCard
          label="Checked In"
          value={checkedInCount}
          subtitle="passes • Verified at terminal"
          icon={CheckCircle2}
          tone="mint"
        />
        <KpiMetricCard
          label="Pending"
          value={remainingCount}
          subtitle="remaining • Waiting for check-in"
          icon={Clock}
          tone="coral"
        />
        {/* Turnout Rate KPI Card with responsive baseline + full-width green progress bar */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-3.5 sm:p-5 shadow-none transition-colors hover:border-[#C9C0AC] flex flex-col justify-between">
          <div className="relative z-10 flex items-center gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-[#FEF08A] text-[#854D0E]">
              <BarChart3 className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2]" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] sm:text-xs font-semibold text-[#5C6475] block truncate">
                Turnout Rate
              </span>
              <div className="mt-0.5 flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
                <span className="text-xl sm:text-[28px] font-black tracking-tight text-[#172033] tabular-nums leading-tight">
                  {attendanceRate}%
                </span>
                <span className="hidden sm:inline text-xs font-semibold text-[#5C6475]">turnout</span>
              </div>
            </div>
          </div>
          <div className="mt-3 sm:mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#EFE9DA]">
            <div
              className="h-full rounded-full bg-[#22A06B] transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, attendanceRate))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Split Interface */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Camera Scanner & Verification Outcome */}
        <div className="lg:col-span-6 flex flex-col space-y-5">
          {/* Scanner Card */}
          <MemphisCard className="p-4 sm:p-6 flex flex-col overflow-visible">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
              <div className="flex items-start gap-2.5">
                <ScanLine className="h-5 w-5 text-[#172033] shrink-0 mt-0.5 stroke-[2.2]" />
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#172033] leading-snug">
                    Camera QR Scanner
                  </h2>
                  <p className="text-xs text-[#5C6475] mt-0.5">
                    Run a live camera scan to check in participant passes or printed QR badges.
                  </p>
                </div>
              </div>

              {/* Camera Action Controls */}
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                {isCameraActive ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={stopCameraStream}
                    className="w-full sm:w-auto flex-1 sm:flex-initial justify-center rounded-xl text-xs font-bold text-[#172033] bg-[#FFFDF7] border-[#DDD6C5] hover:bg-[#FAF4E6] px-4 h-10 sm:h-9"
                  >
                    <VideoOff className="h-3.5 w-3.5 mr-1.5" />
                    Stop Camera
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="charcoal"
                    size="sm"
                    onClick={() => startCamera(selectedDeviceId)}
                    className="w-full sm:w-auto justify-center rounded-xl text-xs font-bold bg-[#172033] text-[#FFFDF7] hover:bg-[#222E46] px-4 h-10 sm:h-9"
                  >
                    <Camera className="h-3.5 w-3.5 mr-1.5" />
                    Start Camera
                  </Button>
                )}

                {torchSupported && isCameraActive && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleTorch}
                    className={`rounded-xl text-xs h-9 px-3 border-[#DDD6C5] ${
                      torchEnabled
                        ? "bg-[#FFD600] text-[#172033] border-[#E5C200]"
                        : "bg-[#FFFDF7] text-[#172033]"
                    }`}
                    aria-label="Toggle flashlight torch"
                  >
                    <Flashlight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {/* Warm-Ivory Memphis-Framed Viewfinder Area */}
            <div
              className={`relative mb-4 flex flex-col items-center justify-center rounded-[16px] border border-[#E8E1D1] min-h-[340px] sm:min-h-[370px] py-14 px-6 sm:py-16 overflow-hidden transition-colors ${
                isCameraActive ? "bg-[#172033] text-white" : "bg-[#FDFBF5] text-[#172033]"
              }`}
            >
              {/* Memphis Geometric Corner Accents (shown when camera is paused) */}
              {!isCameraActive && (
                <>
                  {/* Top-Left: Cobalt #1769E8 quarter-circle arc */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 84 84"
                    fill="none"
                    className="pointer-events-none absolute top-0 left-0 h-20 w-20 select-none scale-75 sm:scale-100 origin-top-left"
                  >
                    <path d="M 0 0 L 76 0 A 76 76 0 0 1 0 76 Z" fill="#1769E8" />
                  </svg>

                  {/* Bottom-Left: 5x4 Memphis Dot Grid + Sunburst #FFD600 quarter-circle */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 140 164"
                    fill="none"
                    className="pointer-events-none absolute bottom-0 left-0 h-40 w-36 select-none scale-75 sm:scale-100 origin-bottom-left"
                  >
                    {[0, 1, 2, 3, 4].map((col) =>
                      [0, 1, 2, 3].map((row) => (
                        <circle
                          key={`vf-dot-${col}-${row}`}
                          cx={22 + col * 15}
                          cy={18 + row * 14}
                          r="2.1"
                          fill="#172033"
                        />
                      ))
                    )}
                    <path d="M 0 82 A 82 82 0 0 1 82 164 L 0 164 Z" fill="#FFD600" />
                  </svg>

                  {/* Bottom-Right: Coral #F04438 arc + ink/white diagonal-striped wedge */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 132 132"
                    fill="none"
                    className="pointer-events-none absolute bottom-0 right-0 h-32 w-32 select-none scale-75 sm:scale-100 origin-bottom-right"
                  >
                    <defs>
                      <clipPath id="vf-stripe-wedge">
                        <path d="M 132 48 A 84 84 0 0 0 48 132 L 132 132 Z" />
                      </clipPath>
                    </defs>
                    {/* Outer Coral Arc */}
                    <path d="M 132 22 A 110 110 0 0 0 22 132 L 132 132 Z" fill="#F04438" />
                    {/* Inner Ivory & Diagonal Ink Stripes Wedge */}
                    <g clipPath="url(#vf-stripe-wedge)">
                      <rect x="44" y="44" width="92" height="92" fill="#FFFDF7" />
                      <line x1="36" y1="138" x2="138" y2="36" stroke="#172033" strokeWidth="7" />
                      <line x1="54" y1="138" x2="138" y2="54" stroke="#172033" strokeWidth="7" />
                      <line x1="72" y1="138" x2="138" y2="72" stroke="#172033" strokeWidth="7" />
                      <line x1="90" y1="138" x2="138" y2="90" stroke="#172033" strokeWidth="7" />
                      <line x1="108" y1="138" x2="138" y2="108" stroke="#172033" strokeWidth="7" />
                    </g>
                  </svg>
                </>
              )}

              {/* Live Video Feed */}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover absolute inset-0 transition-opacity duration-300 ${
                  isCameraActive ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              />

              {/* Viewfinder Target Reticle HUD */}
              <div
                className={`relative z-10 flex h-52 w-52 sm:h-64 sm:w-64 items-center justify-center rounded-2xl p-5 ${
                  isCameraActive
                    ? "border border-white/25 bg-black/25 backdrop-blur-[1px]"
                    : "bg-transparent"
                }`}
              >
                {/* 4 Thick L-Shaped Corner Brackets */}
                <div
                  className={`absolute top-0 left-0 h-8 w-8 border-t-[3.5px] border-l-[3.5px] rounded-tl-2xl ${
                    isCameraActive ? "border-white" : "border-[#172033]"
                  }`}
                />
                <div
                  className={`absolute top-0 right-0 h-8 w-8 border-t-[3.5px] border-r-[3.5px] rounded-tr-2xl ${
                    isCameraActive ? "border-white" : "border-[#172033]"
                  }`}
                />
                <div
                  className={`absolute bottom-0 left-0 h-8 w-8 border-b-[3.5px] border-l-[3.5px] rounded-bl-2xl ${
                    isCameraActive ? "border-white" : "border-[#172033]"
                  }`}
                />
                <div
                  className={`absolute bottom-0 right-0 h-8 w-8 border-b-[3.5px] border-r-[3.5px] rounded-br-2xl ${
                    isCameraActive ? "border-white" : "border-[#172033]"
                  }`}
                />

                {/* Laser Scanning Indicator */}
                {isCameraActive && isScanningActive && (
                  <div className="absolute left-4 right-4 h-0.5 bg-gradient-to-r from-transparent via-[#FFD600] to-transparent shadow-[0_0_8px_rgba(255,214,0,0.85)] animate-pulse" />
                )}

                {/* Center Idle State */}
                {!isCameraActive && (
                  <div className="flex flex-col items-center text-center px-3">
                    <QrCode className="h-16 w-16 text-[#172033] stroke-[2] mb-3.5" />
                    <span className="text-[15px] font-black text-[#172033] tracking-tight">
                      Camera is paused
                    </span>
                    <span className="text-xs font-medium text-[#5C6475] mt-1 leading-relaxed">
                      Click &ldquo;Start Camera&rdquo; above to begin scanning QR passes.
                    </span>
                  </div>
                )}
              </div>

              {/* Error Notice */}
              {cameraError && (
                <div className="absolute bottom-4 left-4 right-4 z-20 rounded-xl bg-[#172033]/95 border border-white/15 p-3 text-xs text-[#FFFDF7] flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#FFD600]" />
                  <p>{cameraError}</p>
                </div>
              )}

              {/* Camera active status watermark + live scan feedback HUD */}
              {isCameraActive && (
                <div className="absolute bottom-3 left-4 right-4 z-10 flex items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex items-center gap-2 text-white/90 bg-[#172033]/80 backdrop-blur-[2px] px-2.5 py-1 rounded-full">
                    <span className="h-2 w-2 rounded-full bg-[#22A06B] animate-ping" />
                    <span>{isVerifyingQr ? "VERIFYING PASS..." : "LIVE SCANNER ACTIVE"}</span>
                  </div>
                  {scanOutcome.status !== "idle" && !isVerifyingQr && (
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold text-[10px] uppercase tracking-wider ${
                        scanOutcome.status === "accepted"
                          ? "bg-[#22A06B] text-white"
                          : scanOutcome.status === "already_checked_in"
                          ? "bg-[#FFD600] text-[#172033]"
                          : "bg-[#F04438] text-white"
                      }`}
                    >
                      {scanOutcome.status === "accepted"
                        ? "Entered ✓"
                        : scanOutcome.status === "already_checked_in"
                        ? "Already In"
                        : "Failed ✕"}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Immediate Inline Scan Status Banner */}
            {(isVerifyingQr || scanOutcome.status !== "idle") && (
              <div
                className={`mb-4 rounded-xl border p-3.5 text-xs flex items-start justify-between gap-3 ${
                  isVerifyingQr
                    ? "border-[#1769E8]/30 bg-[#EFF6FF] text-[#1E3A8A]"
                    : scanOutcome.status === "accepted"
                    ? "border-[#22A06B]/40 bg-[#ECFDF5] text-[#065F46]"
                    : scanOutcome.status === "already_checked_in"
                    ? "border-[#E5C200] bg-[#FEFCE8] text-[#854D0E]"
                    : "border-[#F04438]/40 bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {isVerifyingQr ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0 mt-0.5" />
                  ) : scanOutcome.status === "accepted" ? (
                    <CheckCircle2 className="h-4 w-4 text-[#22A06B] shrink-0 mt-0.5" />
                  ) : scanOutcome.status === "already_checked_in" ? (
                    <AlertCircle className="h-4 w-4 text-[#CA8A04] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[#F04438] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">
                      {isVerifyingQr
                        ? "Scanning & Verifying QR Pass..."
                        : scanOutcome.status === "accepted"
                        ? `Checked In & Entered${scanOutcome.participant ? `: ${scanOutcome.participant.name}` : ""}`
                        : scanOutcome.status === "already_checked_in"
                        ? `Already Checked In${scanOutcome.participant ? `: ${scanOutcome.participant.name}` : ""}`
                        : "Scan Failed / Invalid Pass"}
                    </div>
                    {!isVerifyingQr && (
                      <p className="mt-0.5 opacity-90 leading-relaxed">{scanOutcome.message}</p>
                    )}
                  </div>
                </div>
                {!isVerifyingQr && scanOutcome.timestamp && (
                  <span className="shrink-0 font-mono text-[10px] opacity-75">
                    {scanOutcome.timestamp}
                  </span>
                )}
              </div>
            )}

            {/* Camera Settings / Switcher Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5C6475] pt-1">
              <div className="flex items-center gap-2 w-full sm:w-64">
                <span className="shrink-0 font-semibold text-[#172033]">Device:</span>
                <CustomSelect
                  options={cameraOptions}
                  value={selectedDeviceId || "default"}
                  onChange={handleDeviceChange}
                  className="w-full text-xs bg-[#FFFDF7] border-[#DDD6C5] rounded-xl"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  if (availableDevices.length > 1) {
                    const currentIndex = availableDevices.findIndex((d) => d.deviceId === selectedDeviceId);
                    const nextIndex = (currentIndex + 1) % availableDevices.length;
                    handleDeviceChange(availableDevices[nextIndex].deviceId);
                  } else {
                    startCamera(selectedDeviceId);
                  }
                }}
                className="inline-flex items-center gap-1.5 font-bold text-[#172033] hover:text-[#1769E8] transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Cycle Camera Device</span>
              </button>
            </div>

            {/* Quick Test Simulation Pass Scans (Preview Mode Only) */}
            {allowSimulation && (
              <div className="mt-4 pt-4 border-t border-[#E8E1D1]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C6475] flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[#172033]" />
                    Simulate QR Pass Scan (Testing Action)
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {eventParticipants.slice(0, 3).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleCodeDetected(p.registrationId, "simulation")}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DDD6C5] bg-[#FFFBF2] px-3 py-1 text-xs font-semibold text-[#172033] hover:bg-[#FAF4E6] transition-colors"
                    >
                      <span>{p.name.split(" ")[0]}</span>
                      <span className="font-mono text-[10px] text-[#5C6475]">
                        ({p.registrationId.replace("REG-2026-", "")})
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleCodeDetected("REG-INVALID-9999", "simulation")}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#C9C0AC] bg-[#FFFDF7] px-3 py-1 text-xs font-medium text-[#5C6475] hover:bg-[#FAF4E6] transition-colors"
                  >
                    <span>Test Invalid Ticket</span>
                  </button>
                </div>
              </div>
            )}
          </MemphisCard>

          {/* Real-time Verification Outcome Card */}
          <MemphisCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8E1D1]">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#5C6475]">
                Credential Verification Outcome
              </h3>
              {scanOutcome.timestamp && (
                <span className="text-[11px] font-mono text-[#5C6475]">
                  Scanned at {scanOutcome.timestamp}
                </span>
              )}
            </div>

            <div className="mt-4">
              {/* Outcome: ACCEPTED */}
              {scanOutcome.status === "accepted" && scanOutcome.participant && (
                <div className="rounded-xl border border-[#22A06B]/30 bg-[#FFFBF2] text-[#172033] p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#22A06B] text-white">
                        <Check className="h-5 w-5 stroke-[3]" />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold uppercase tracking-wide text-[#172033]">
                          Access Granted • Valid Ticket
                        </div>
                        <div className="text-xs text-[#5C6475]">
                          {scanOutcome.message}
                        </div>
                      </div>
                    </div>
                    <Badge variant="secondary" className="bg-[#DCFCE7] text-[#166534] border-[#BBF7D0] text-[10px] font-bold">
                      {scanOutcome.method?.toUpperCase()}
                    </Badge>
                  </div>

                  {/* Attendee Details Grid */}
                  <div className="grid grid-cols-2 gap-3 border-t border-[#E8E1D1] pt-3 text-xs">
                    <div>
                      <span className="text-[#5C6475] text-[10px] uppercase font-mono">Attendee Name</span>
                      <strong className="text-sm text-[#172033] font-bold block">{scanOutcome.participant.name}</strong>
                    </div>
                    <div>
                      <span className="text-[#5C6475] text-[10px] uppercase font-mono">Registration ID</span>
                      <strong className="font-mono text-[#172033] text-xs block">{scanOutcome.participant.registrationId}</strong>
                    </div>
                    <div>
                      <span className="text-[#5C6475] text-[10px] uppercase font-mono">Team / Affiliation</span>
                      <span className="text-[#172033] block">{scanOutcome.participant.teamName || "Individual Participant"}</span>
                    </div>
                    <div>
                      <span className="text-[#5C6475] text-[10px] uppercase font-mono">Department</span>
                      <span className="text-[#172033] block">{scanOutcome.participant.department || "General"}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E8E1D1] pt-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setInspectorParticipant(scanOutcome.participant || null)}
                      className="rounded-full bg-[#FFFDF7] hover:bg-[#FAF4E6] text-[#172033] border-[#DDD6C5] text-xs font-bold"
                    >
                      <Eye className="h-3.5 w-3.5 mr-1.5" />
                      Inspect Full Pass
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleUndoCheckIn(scanOutcome.participant!.id)}
                      className="text-xs text-[#5C6475] hover:text-[#172033] underline inline-flex items-center gap-1 font-semibold"
                    >
                      <Undo2 className="h-3 w-3" />
                      Undo Check-in
                    </button>
                  </div>
                </div>
              )}

              {/* Outcome: ALREADY CHECKED IN */}
              {scanOutcome.status === "already_checked_in" && scanOutcome.participant && (
                <div className="rounded-xl border border-[#E5C200] bg-[#FEFCE8] p-5 space-y-3">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#172033]">
                    <AlertCircle className="h-5 w-5 text-[#CA8A04]" />
                    <span>Already Checked In</span>
                  </div>
                  <p className="text-xs text-[#5C6475]">{scanOutcome.message}</p>
                  <div className="text-xs border-t border-[#E5C200]/40 pt-3 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[#172033]">{scanOutcome.participant.name}</span>
                      <span className="font-mono text-[#5C6475] ml-2">({scanOutcome.participant.registrationId})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setInspectorParticipant(scanOutcome.participant || null)}
                        className="rounded-full text-xs h-7 bg-[#FFFDF7] border-[#DDD6C5] text-[#172033]"
                      >
                        Inspect
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleUndoCheckIn(scanOutcome.participant!.id)}
                        className="text-xs h-7 text-[#5C6475] hover:text-[#172033]"
                      >
                        Reset Status
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Outcome: NOT FOUND */}
              {scanOutcome.status === "not_found" && (
                <div className="rounded-xl border border-[#F04438]/35 bg-[#FEF2F2] p-5 space-y-3">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#991B1B]">
                    <AlertCircle className="h-5 w-5 text-[#F04438]" />
                    <span>Verification Failed / Pass Not Found</span>
                  </div>
                  <p className="text-xs text-[#7F1D1D]">{scanOutcome.message}</p>
                  <p className="text-[11px] text-[#5C6475]">
                    Tip: Search participant by full student name or university email address in the manual roster on the right.
                  </p>
                </div>
              )}

              {/* Outcome: IDLE */}
              {scanOutcome.status === "idle" && (
                <div className="rounded-[12px] bg-[#FFFBF2] border border-[#E8E1D1] p-7 text-center text-xs text-[#5C6475] flex flex-col items-center justify-center">
                  <Clock className="h-7 w-7 text-[#5C6475]/50 mb-2" />
                  <span className="font-semibold text-[#172033]">{scanOutcome.message}</span>
                  <span className="text-[11px] text-[#5C6475] mt-1">
                    Terminal ready for next incoming participant.
                  </span>
                </div>
              )}
            </div>
          </MemphisCard>
        </div>

        {/* Right Column: Manual Roster Lookup & Live Audit Ledger */}
        <div className="lg:col-span-6 flex flex-col space-y-5">
          {/* Manual Attendee Search & Roster Desk */}
          <MemphisCard className="p-5 sm:p-6 flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 pb-4">
              <div className="flex items-start gap-2.5">
                <Search className="h-5 w-5 text-[#172033] shrink-0 mt-0.5 stroke-[2.2]" />
                <div>
                  <h2 className="text-[16px] font-extrabold text-[#172033] leading-snug">
                    Manual Registration Lookup Desk
                  </h2>
                  <p className="text-xs text-[#5C6475] mt-0.5">
                    Search and verify attendees by Name, Email or Registration ID.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center self-start rounded-full bg-[#FEF3C7] border border-[#F5E08A] px-3 py-1 text-xs font-bold text-[#854D0E] tabular-nums shrink-0">
                {filteredRoster.length} {filteredRoster.length === 1 ? "match" : "matches"}
              </span>
            </div>

            {/* Search Input Bar */}
            <form onSubmit={handleManualSearchSubmit} className="flex gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475]" />
                <Input
                  placeholder="Search by Name, Reg ID (e.g. REG-2026-0012), Email..."
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  className="pl-10 h-10 text-xs font-medium bg-[#FFFDF7] border-[#DDD6C5] rounded-xl text-[#172033] placeholder:text-[#8C93A3]"
                />
              </div>
              <Button
                type="submit"
                variant="charcoal"
                className="rounded-xl shrink-0 text-xs font-bold px-5 h-10 bg-[#172033] text-[#FFFDF7] hover:bg-[#222E46]"
              >
                Verify
              </Button>
            </form>

            {/* Individual Bordered Status Pills */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <MemphisFilterPill
                active={activeTab === "all"}
                count={totalEligible}
                onClick={() => setActiveTab("all")}
              >
                All
              </MemphisFilterPill>
              <MemphisFilterPill
                active={activeTab === "pending"}
                count={remainingCount}
                onClick={() => setActiveTab("pending")}
              >
                Pending
              </MemphisFilterPill>
              <MemphisFilterPill
                active={activeTab === "checked_in"}
                count={checkedInCount}
                onClick={() => setActiveTab("checked_in")}
              >
                Checked In
              </MemphisFilterPill>
            </div>

            {/* Attendee Roster List */}
            <div className="mt-4 max-h-[380px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-[#EFE9DA]">
              {filteredRoster.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#5C6475]">
                  No registered attendees match &ldquo;{manualQuery}&rdquo; under this filter.
                </div>
              ) : (
                filteredRoster.map((participant) => {
                  const isChecked = participant.attendanceStatus === "checked_in";
                  return (
                    <div
                      key={participant.id}
                      className="pt-3 pb-3 first:pt-2 flex items-center justify-between gap-3 hover:bg-[#FAF4E6]/60 px-2.5 rounded-xl transition-colors"
                    >
                      {/* Left: Avatar & Info */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            isChecked
                              ? "bg-[#22A06B] text-white ring-4 ring-[#DCFCE7]"
                              : "bg-[#F3EDE0] text-[#172033] border border-[#DDD6C5]"
                          }`}
                        >
                          {isChecked ? <Check className="h-4 w-4 stroke-[3]" /> : participant.name.charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0 flex-1 py-0.5">
                          {/* Primary Line: Attendee Name + Team Pill */}
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[14px] font-bold text-[#172033] truncate leading-snug">
                              {participant.name}
                            </span>
                            {participant.teamName && (
                              <span className="inline-flex items-center rounded-md bg-[#F3EDE0] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#5C6475] truncate shrink-0">
                                {participant.teamName}
                              </span>
                            )}
                          </div>

                          {/* Secondary Line: Reg ID + Dot + Email */}
                          <div className="flex items-center gap-2 text-xs leading-tight mt-1 min-w-0">
                            <span className="font-mono text-[11px] tabular-nums tracking-tight text-[#5C6475] shrink-0 select-all font-medium">
                              {participant.registrationId}
                            </span>
                            <span className="text-[#C9C0AC] select-none text-[10px]">•</span>
                            <span
                              className="text-[12px] font-medium text-[#5C6475] truncate"
                              title={participant.email}
                            >
                              {participant.email}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Eye Icon + Status Pill / Check In CTA */}
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setInspectorParticipant(participant)}
                          className="h-8 w-8 p-0 rounded-full text-[#172033]/70 hover:text-[#172033] hover:bg-[#F3EDE0]"
                          aria-label={`Inspect pass for ${participant.name}`}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>

                        <button
                          type="button"
                          onClick={() => toggleParticipantCheckIn(participant)}
                          className={`inline-flex items-center gap-1.5 rounded-full text-xs h-8 px-3.5 font-bold transition-colors whitespace-nowrap ${
                            isChecked
                              ? "bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0] hover:bg-[#BBF7D0]"
                              : "bg-[#172033] text-[#FFFDF7] hover:bg-[#222E46]"
                          }`}
                        >
                          {isChecked && <CheckCircle2 className="h-3.5 w-3.5 text-[#166534]" />}
                          <span>{isChecked ? "Checked In" : "Check In"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </MemphisCard>

          {/* Live Recent Check-ins Ledger (Audit Log) */}
          <MemphisCard className="p-5 sm:p-6">
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#172033] stroke-[2.2]" />
                <h3 className="text-[15px] font-extrabold text-[#172033]">
                  Terminal Check-in Ledger
                </h3>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#F3EDE0] border border-[#E8E1D1] px-3 py-1 text-xs font-bold text-[#5C6475] tabular-nums">
                Session Audit Log ({checkInLog.length})
              </span>
            </div>

            {checkInLog.length === 0 ? (
              <div className="rounded-[12px] border border-[#E8E1D1] bg-[#FFFBF2] py-10 px-4 text-center flex flex-col items-center justify-center gap-2">
                <FileText className="h-6 w-6 text-[#5C6475] stroke-[1.75]" />
                <p className="text-xs font-medium text-[#5C6475]">
                  No check-ins recorded in this active terminal session yet.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EFE9DA] max-h-[220px] overflow-y-auto pr-1">
                {checkInLog.map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex items-center justify-between text-xs gap-2 hover:bg-[#FAF4E6]/60 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-2 w-2 rounded-full bg-[#22A06B] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-bold text-[#172033] truncate leading-snug">
                          {log.participantName}
                        </div>
                        <div className="text-xs leading-tight text-[#5C6475] flex items-center gap-2 mt-0.5 min-w-0">
                          <span className="font-mono text-[11px] tabular-nums tracking-tight select-all font-medium shrink-0">
                            {log.registrationId}
                          </span>
                          <span className="text-[#C9C0AC] select-none text-[10px]">•</span>
                          <span className="capitalize text-[12px]">{log.method}</span>
                          <span className="text-[#C9C0AC] select-none text-[10px]">•</span>
                          <span className="font-mono text-[11px] tabular-nums">{log.timestamp}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUndoCheckIn(log.participantId)}
                      className="text-xs text-[#5C6475] hover:text-[#172033] underline font-semibold shrink-0"
                    >
                      Undo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </MemphisCard>
        </div>
      </div>

      {/* Pass Inspector SlideOver Drawer */}
      <SlideOver
        isOpen={Boolean(inspectorParticipant)}
        onClose={() => setInspectorParticipant(null)}
        title="Participant Pass Inspector"
        subtitle="Digital Ticket Credential & Verification Audit"
        widthClass="max-w-lg"
      >
        {inspectorParticipant && (
          <div className="flex flex-col space-y-6">
            {/* Visual Pass Badge */}
            <div className="rounded-xl border border-[#17191C]  bg-[#17191C] text-white p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_70%)] pointer-events-none" />

              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-white/50">
                    SKETCH OFFICIAL ENTRY PASS
                  </span>
                  <h3 className="text-lg font-extrabold text-white mt-0.5">
                    {inspectorParticipant.eventTitle}
                  </h3>
                </div>
                <Badge
                  variant="secondary"
                  className={
                    inspectorParticipant.attendanceStatus === "checked_in"
                      ? "bg-white text-[#34383D] font-bold"
                      : "bg-white/10 text-white border-white/20"
                  }
                >
                  {inspectorParticipant.attendanceStatus === "checked_in" ? "CHECKED IN" : "VALID PASS"}
                </Badge>
              </div>

              {/* Real Scannable QR Pass */}
              <div className="my-6 flex flex-col items-center justify-center p-4 rounded-xl bg-white text-[#34383D]">
                <ParticipantQrCode
                  value={inspectorParticipant.qrCredentialId || inspectorParticipant.registrationId}
                  size={160}
                />
                <span className="mt-2 font-mono text-xs font-bold tracking-wider text-[#34383D]">
                  {inspectorParticipant.registrationId}
                </span>
                <span className="text-[10px] text-[#858B93]">
                  Credential Hash: {inspectorParticipant.qrCredentialId}
                </span>
              </div>

              {/* Attendee Info Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs border-t border-white/10 pt-4">
                <div>
                  <span className="text-white/50 text-[10px] uppercase font-mono block">Attendee</span>
                  <span className="font-bold text-white text-sm">{inspectorParticipant.name}</span>
                </div>
                <div>
                  <span className="text-white/50 text-[10px] uppercase font-mono block">Department</span>
                  <span className="text-white/90">{inspectorParticipant.department || "General"}</span>
                </div>
                <div>
                  <span className="text-white/50 text-[10px] uppercase font-mono block">Team</span>
                  <span className="text-white/90">{inspectorParticipant.teamName || "Individual"}</span>
                </div>
                <div>
                  <span className="text-white/50 text-[10px] uppercase font-mono block">Academic Year</span>
                  <span className="text-white/90">{inspectorParticipant.year || "N/A"}</span>
                </div>
              </div>
            </div>

            {/* Registration Details List */}
            <div className="rounded-xl border border-[#E5E7E9]  bg-white p-4 space-y-3 text-xs">
              <h4 className="font-bold text-[#34383D]  text-xs uppercase tracking-wider text-[#858B93] ">
                Credential Metadata
              </h4>

              <div className="flex items-center justify-between py-1 border-b border-[#F0F1F2] dark:border-[#262A2E]">
                <span className="text-[#858B93]  flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> Email Address
                </span>
                <span className="font-medium text-[#34383D] ">{inspectorParticipant.email}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-[#F0F1F2] dark:border-[#262A2E]">
                <span className="text-[#858B93]  flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> Phone
                </span>
                <span className="font-medium text-[#34383D] ">{inspectorParticipant.phone || "Not provided"}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-[#F0F1F2] dark:border-[#262A2E]">
                <span className="text-[#858B93]  flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" /> Registered Date
                </span>
                <span className="font-medium text-[#34383D] ">
                  {new Date(inspectorParticipant.registeredAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>

              {inspectorParticipant.checkedInAt && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-[#858B93]  flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> Verified At
                  </span>
                  <span className="font-medium text-[#34383D] ">
                    {new Date(inspectorParticipant.checkedInAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex items-center gap-3 pt-2">
              <Button
                type="button"
                variant={inspectorParticipant.attendanceStatus === "checked_in" ? "outline" : "charcoal"}
                className="flex-1 rounded-full text-xs font-bold h-11"
                onClick={() => toggleParticipantCheckIn(inspectorParticipant)}
              >
                {inspectorParticipant.attendanceStatus === "checked_in" ? (
                  <>
                    <Undo2 className="h-4 w-4 mr-1.5" />
                    Cancel Check-in
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    Confirm Check-in & Grant Entry
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-full text-xs h-11 px-4 border-[#E5E7E9] "
                onClick={() => setInspectorParticipant(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
