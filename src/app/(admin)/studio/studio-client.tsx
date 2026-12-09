"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Palette,
  Sparkles,
  Layers,
  Save,
  CheckCircle,
  Copy,
  Upload,
  Calendar,
  Eye,
  Sliders,
  Move,
  ZoomIn,
  ZoomOut,
  Maximize2,
  AlertTriangle,
  RefreshCw,
  QrCode,
  Ticket,
  ChevronRight,
  ShieldCheck,
  Undo2,
  Redo2,
  Check,
  FileText,
  Printer,
  Mail,
  ChevronDown,
  Scissors,
  Image as ImageIcon,
  Trash2,
  RotateCcw,
  Plus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Download,
  Type,
  ChevronsUp,
  ChevronsDown,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Rocket,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { CustomSwitch } from "@/components/ui/custom-switch";
import { CustomSelect } from "@/components/ui/custom-select";
import { TicketTemplate, TicketTemplateVersion, EventItem } from "@/types";
import {
  saveTemplateDraftAction,
  publishTemplateVersionAction,
  assignEventTemplateAction,
  createTicketTemplateAction,
  getTicketTemplateAction,
  uploadTicketBackgroundAction,
} from "@/app/actions/ticket-actions";
import { TicketDesignData, CanvasElement } from "@/lib/validations/ticket-schemas";
import { UnifiedTicketCard } from "@/components/ticket/unified-ticket-card";
import { generateUnifiedTicketSvg } from "@/lib/ticket/ticket-renderer";
import { ColorPickerField } from "@/components/ui/circular-color-picker";
import {
  computeSmartSnaps,
  alignElementToCanvas,
  AlignmentAction,
  SnapGuide,
} from "@/components/studio-core/snap-engine";
import { evaluateContrast, blendHexColors } from "@/components/studio-core/contrast-guard";
import { extractPaletteFromImageUrl } from "@/components/studio-core/palette-extractor";
import { useStudioKeyboard } from "@/components/studio-core/use-studio-keyboard";
import { FloatingAlignBar } from "@/components/studio-core/floating-align-bar";
import { SnapGuidesOverlay } from "@/components/studio-core/snap-guides-overlay";
import { TICKET_STUDIO_PRESETS } from "@/components/studio-core/studio-presets";
import {
  MemphisHeroBanner,
  MemphisCard,
  MemphisFilterPill,
} from "@/components/theme/memphis-ui";

interface StudioClientProps {
  initialTemplates: TicketTemplate[];
  initialEvents: EventItem[];
  initialError?: string | null;
  isPreview: boolean;
}

const STARTER_TEMPLATES: Record<string, TicketDesignData> = {
  "petal-pop-memphis": {
    layout: "cinematic-horizontal",
    canvas: { width: 800, height: 380, unit: "px" },
    theme: {
      background: "#FAF8F3",
      surface: "#FFFEF6",
      accent: "#E63946",
      textColor: "#1C1917",
      secondaryTextColor: "#5C6475",
      borderColor: "#E7E0D3",
      fontFamily: "cinematic",
    },
    stub: {
      perforationPosition: "right",
      stubWidth: 240,
      badgeText: "SUBMIT PASS",
      showPerforationDots: true,
    },
    qr: {
      size: 180,
      label: "SCAN TO VERIFY",
      rotating: true,
      refreshIntervalSec: 30,
    },
    elements: [],
  },
  "cinematic-midnight": {
    layout: "cinematic-horizontal",
    canvas: { width: 800, height: 380, unit: "px" },
    theme: {
      background: "#111315",
      surface: "#181B1E",
      accent: "#E2B857",
      textColor: "#F3F4F6",
      secondaryTextColor: "#9CA3AF",
      borderColor: "#2C3136",
      fontFamily: "cinematic",
    },
    stub: {
      perforationPosition: "right",
      stubWidth: 240,
      badgeText: "ENTRY PASS",
      showPerforationDots: true,
    },
    qr: {
      size: 180,
      label: "SCAN TO VERIFY",
      rotating: true,
      refreshIntervalSec: 30,
    },
    elements: [
      {
        id: "el-title",
        type: "text",
        x: 40,
        y: 60,
        width: 480,
        height: 48,
        zIndex: 2,
        isLocked: true,
        bindingKey: "event_title",
        text: "Sample Event Name",
        fontSize: 26,
        fontWeight: "extrabold",
        color: "#F3F4F6",
        alignment: "left",
      },
      {
        id: "el-badge",
        type: "badge",
        x: 40,
        y: 28,
        width: 140,
        height: 24,
        zIndex: 2,
        isLocked: false,
        bindingKey: "category",
        text: "ADMIT ONE",
        fontSize: 10,
        fontWeight: "bold",
        color: "#E2B857",
        alignment: "left",
      },
      {
        id: "el-attendee",
        type: "text",
        x: 40,
        y: 130,
        width: 300,
        height: 36,
        zIndex: 2,
        isLocked: true,
        bindingKey: "attendee_name",
        text: "Participant Name",
        fontSize: 18,
        fontWeight: "bold",
        color: "#F3F4F6",
        alignment: "left",
      },
      {
        id: "el-ticket-no",
        type: "text",
        x: 40,
        y: 290,
        width: 260,
        height: 30,
        zIndex: 2,
        isLocked: true,
        bindingKey: "ticket_number",
        text: "TKT-2026-0001",
        fontSize: 12,
        fontWeight: "medium",
        color: "#E2B857",
        alignment: "left",
      },
      {
        id: "el-venue",
        type: "text",
        x: 40,
        y: 195,
        width: 320,
        height: 26,
        zIndex: 1,
        isLocked: false,
        bindingKey: "venue",
        text: "Convention Center &bull; Main Hall",
        fontSize: 12,
        fontWeight: "medium",
        color: "#9CA3AF",
        alignment: "left",
      },
    ],
  },
  "minimal-carbon": {
    layout: "modern-compact",
    canvas: { width: 800, height: 380, unit: "px" },
    theme: {
      background: "#0A0B0D",
      surface: "#141619",
      accent: "#38BDF8",
      textColor: "#F1F5F9",
      secondaryTextColor: "#64748B",
      borderColor: "#1E293B",
      fontFamily: "sans",
    },
    stub: {
      perforationPosition: "right",
      stubWidth: 220,
      badgeText: "GENERAL ADMISSION",
      showPerforationDots: true,
    },
    qr: {
      size: 160,
      label: "SCAN TO VERIFY",
      rotating: true,
      refreshIntervalSec: 30,
    },
    elements: [],
  },
  "vip-emerald": {
    layout: "cinematic-horizontal",
    canvas: { width: 800, height: 380, unit: "px" },
    theme: {
      background: "#0B110D",
      surface: "#111B14",
      accent: "#10B981",
      textColor: "#ECFDF5",
      secondaryTextColor: "#6EE7B7",
      borderColor: "#064E3B",
      fontFamily: "cinematic",
    },
    stub: {
      perforationPosition: "right",
      stubWidth: 240,
      badgeText: "STAGE PASS",
      showPerforationDots: true,
    },
    qr: {
      size: 180,
      label: "SCAN TO VERIFY",
      rotating: true,
      refreshIntervalSec: 30,
    },
    elements: [],
  },
  "electric-pulse": {
    layout: "modern-compact",
    canvas: { width: 800, height: 380, unit: "px" },
    theme: {
      background: "#0E0C16",
      surface: "#171424",
      accent: "#A855F7",
      textColor: "#FAF5FF",
      secondaryTextColor: "#C084FC",
      borderColor: "#3B0764",
      fontFamily: "mono",
    },
    stub: {
      perforationPosition: "right",
      stubWidth: 230,
      badgeText: "CYBER PASS",
      showPerforationDots: true,
    },
    qr: {
      size: 170,
      label: "LIVE SECURE KEY",
      rotating: true,
      refreshIntervalSec: 30,
    },
    elements: [],
  },
};

export default function StudioClient({
  initialTemplates,
  initialEvents,
  initialError,
  isPreview,
}: StudioClientProps) {
  const [templates, setTemplates] = useState<TicketTemplate[]>(initialTemplates);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplates[0]?.id || "77777777-7777-7777-7777-777777770001"
  );
  const [activeVersionNumber, setActiveVersionNumber] = useState<number>(1);
  const [editorMode, setEditorMode] = useState<"customizer" | "visual" | "preview">("customizer");
  const [previewTab, setPreviewTab] = useState<"ticket" | "email" | "print">("ticket");

  // Design state with undo/redo history (defaults to bright Memphis editorial pass)
  const [design, setDesign] = useState<TicketDesignData>(STARTER_TEMPLATES["petal-pop-memphis"]);
  const [history, setHistory] = useState<TicketDesignData[]>([STARTER_TEMPLATES["petal-pop-memphis"]]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("petal-pop-memphis");

  // Hydrate latest saved version (draft or published) whenever the selected template changes
  useEffect(() => {
    if (!selectedTemplateId) return;
    let cancelled = false;
    getTicketTemplateAction(selectedTemplateId)
      .then((res) => {
        if (cancelled || !res.success || !res.data?.versions?.length) return;
        const sorted = [...res.data.versions].sort(
          (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
        );
        const latest = sorted[0];
        if (latest?.designData) {
          setDesign(latest.designData as TicketDesignData);
          setHistory([latest.designData as TicketDesignData]);
          setHistoryIdx(0);
          setActiveVersionNumber(latest.versionNumber || 1);
        }
      })
      .catch(() => {
        // Keep starter preset on hydration error
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTemplateId]);

  // Selected element for advanced canvas editor
  const [selectedElementId, setSelectedElementId] = useState<string | null>("el-title");
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [showSafeMargins, setShowSafeMargins] = useState<boolean>(true);
  const [showSyntheticData, setShowSyntheticData] = useState<boolean>(true);

  // Sample Preview Values state
  const [sampleData, setSampleData] = useState({
    eventTitle: initialEvents[0]?.title || "Annual Design & Tech Summit 2026",
    attendeeName: "Aarav Sharma",
    ticketNumber: "TKT-2026-8849-GL",
    teamName: "CodeCraft Orbit",
    venue: initialEvents[0]?.venue || "University Central Auditorium, Zone 1",
    startDate: initialEvents[0]?.startDate || "2026-11-21T10:00:00Z",
    category: (initialEvents[0]?.category || "KEYNOTE & SHOWCASE").toUpperCase(),
    status: "CONFIRMED",
  });
  const [contextEventId, setContextEventId] = useState<string>(initialEvents[0]?.id || "");
  const [isMatchingPalette, setIsMatchingPalette] = useState(false);

  const handleSelectContextEvent = (evtId: string) => {
    setContextEventId(evtId);
    const evt = initialEvents.find((e) => e.id === evtId);
    if (!evt) return;
    setSampleData((prev) => ({
      ...prev,
      eventTitle: evt.title,
      venue: evt.venue || prev.venue,
      startDate: evt.startDate || prev.startDate,
      category: (evt.category || "OFFICIAL EVENT").toUpperCase(),
    }));
  };

  const handleMatchEventPosterPalette = async () => {
    const evt = initialEvents.find((e) => e.id === contextEventId) || initialEvents[0];
    const posterUrl = evt?.heroImage || evt?.posterUrl || evt?.directoryImage;
    if (!posterUrl) {
      setFeedback({ type: "error", text: "Selected event does not have an uploaded poster image yet." });
      return;
    }
    setIsMatchingPalette(true);
    try {
      const palette = await extractPaletteFromImageUrl(posterUrl);
      if (!palette) {
        setFeedback({ type: "error", text: "Could not sample colors from this poster image (CORS or format)." });
        return;
      }
      updateDesign((prev) => ({
        ...prev,
        theme: {
          ...prev.theme,
          background: palette.background,
          surface: palette.surface,
          accent: palette.accent,
          textColor: palette.textColor,
          secondaryTextColor: palette.secondaryTextColor,
          borderColor: palette.borderColor,
        },
      }));
      setFeedback({ type: "success", text: `Matched studio palette to "${evt.title}" poster!` });
    } finally {
      setIsMatchingPalette(false);
    }
  };

  const [inlineEditingId, setInlineEditingId] = useState<string | null>(null);
  const textInputRef = useRef<HTMLInputElement>(null);

  // Helper to pre-populate 6 editable Memphis ticket elements whenever visual canvas is empty
  const buildDefaultMemphisElements = (): CanvasElement[] => {
    const isLightBg = (() => {
      const hex = (design.theme.background || "#FAF8F3").replace(/^#/, "");
      if (hex.length !== 6) return true;
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
    })();
    const primaryInk = design.theme.textColor || (isLightBg ? "#172033" : "#F3F4F6");
    const mutedInk = design.theme.secondaryTextColor || (isLightBg ? "#5C6475" : "#9CA3AF");
    const accentInk = design.theme.accent || "#E63946";

    return [
      {
        id: "el-category",
        type: "badge",
        x: 36,
        y: 30,
        width: 240,
        height: 26,
        zIndex: 2,
        isLocked: false,
        bindingKey: "category",
        text: sampleData.category || "KEYNOTE & SHOWCASE",
        sampleValue: sampleData.category || "KEYNOTE & SHOWCASE",
        fontSize: 12,
        fontWeight: "extrabold",
        color: accentInk,
        alignment: "left",
        letterSpacing: 1.5,
      },
      {
        id: "el-title",
        type: "text",
        x: 36,
        y: 68,
        width: 480,
        height: 52,
        zIndex: 3,
        isLocked: false,
        bindingKey: "event_title",
        text: sampleData.eventTitle || "Annual Design & Tech Summit 2026",
        sampleValue: sampleData.eventTitle || "Annual Design & Tech Summit 2026",
        fontSize: 28,
        fontWeight: "extrabold",
        color: primaryInk,
        alignment: "left",
        lineHeight: 1.1,
      },
      {
        id: "el-venue",
        type: "text",
        x: 36,
        y: 136,
        width: 440,
        height: 28,
        zIndex: 2,
        isLocked: false,
        bindingKey: "venue",
        text: sampleData.venue || "University Central Auditorium, Zone 1",
        sampleValue: sampleData.venue || "University Central Auditorium, Zone 1",
        fontSize: 13,
        fontWeight: "semibold",
        color: mutedInk,
        alignment: "left",
      },
      {
        id: "el-attendee",
        type: "text",
        x: 36,
        y: 214,
        width: 340,
        height: 36,
        zIndex: 2,
        isLocked: false,
        bindingKey: "attendee_name",
        text: sampleData.attendeeName || "Aarav Sharma",
        sampleValue: sampleData.attendeeName || "Aarav Sharma",
        fontSize: 20,
        fontWeight: "bold",
        color: primaryInk,
        alignment: "left",
      },
      {
        id: "el-team",
        type: "badge",
        x: 36,
        y: 262,
        width: 240,
        height: 28,
        zIndex: 2,
        isLocked: false,
        bindingKey: "team_name",
        text: sampleData.teamName || "CodeCraft Orbit",
        sampleValue: sampleData.teamName || "CodeCraft Orbit",
        fontSize: 13,
        fontWeight: "bold",
        color: accentInk,
        alignment: "left",
      },
      {
        id: "el-ticket-no",
        type: "text",
        x: 36,
        y: 312,
        width: 260,
        height: 26,
        zIndex: 2,
        isLocked: false,
        bindingKey: "ticket_number",
        text: sampleData.ticketNumber || "TKT-2026-8849-GL",
        sampleValue: sampleData.ticketNumber || "TKT-2026-8849-GL",
        fontSize: 12,
        fontWeight: "bold",
        color: "#1769E8",
        alignment: "left",
        letterSpacing: 0.8,
      },
    ];
  };

  // Automatically pre-populate 6 editable Memphis elements when opening Visual Canvas Editor with empty elements
  useEffect(() => {
    if (editorMode === "visual" && design.elements.length === 0) {
      const defaults = buildDefaultMemphisElements();
      setDesign((prev) => ({
        ...prev,
        elements: defaults,
      }));
      setSelectedElementId("el-title");
    }
  }, [editorMode]);

  // Helper to get current text of an element (handles dynamic vs custom text)
  const getElementCurrentText = (el: CanvasElement): string => {
    if (el.bindingKey && el.bindingKey !== "custom") {
      switch (el.bindingKey) {
        case "event_title":
          return sampleData.eventTitle || el.sampleValue || el.text || "";
        case "attendee_name":
          return sampleData.attendeeName || el.sampleValue || el.text || "";
        case "ticket_number":
          return sampleData.ticketNumber || el.sampleValue || el.text || "";
        case "venue":
          return sampleData.venue || el.sampleValue || el.text || "";
        case "start_date":
          return sampleData.startDate
            ? new Date(sampleData.startDate).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })
            : el.sampleValue || el.text || "";
        case "team_name":
          return sampleData.teamName || el.sampleValue || el.text || "";
        case "category":
          return sampleData.category || el.sampleValue || el.text || "";
        case "status":
          return sampleData.status || el.sampleValue || el.text || "";
        default:
          break;
      }
    }
    if (typeof el.sampleValue === "string") {
      return el.sampleValue;
    }
    if (typeof el.text === "string") {
      return el.text;
    }
    return "";
  };

  // Helper to update text content or sample value immediately
  const handleUpdateElementText = (id: string, newText: string) => {
    updateDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => {
        if (el.id !== id) return el;
        if (el.bindingKey && el.bindingKey !== "custom") {
          return {
            ...el,
            sampleValue: newText,
            text: newText,
          };
        } else {
          return {
            ...el,
            text: newText,
          };
        }
      }),
    }));

    // Synchronize sampleData if dynamic field
    const targetEl = design.elements.find((e) => e.id === id);
    if (targetEl?.bindingKey && targetEl.bindingKey !== "custom") {
      setSampleData((prev) => {
        const next = { ...prev };
        if (targetEl.bindingKey === "event_title") next.eventTitle = newText;
        else if (targetEl.bindingKey === "attendee_name") next.attendeeName = newText;
        else if (targetEl.bindingKey === "ticket_number") next.ticketNumber = newText;
        else if (targetEl.bindingKey === "venue") next.venue = newText;
        else if (targetEl.bindingKey === "team_name") next.teamName = newText;
        else if (targetEl.bindingKey === "category") next.category = newText;
        else if (targetEl.bindingKey === "status") next.status = newText;
        return next;
      });
    }
  };

  // Duplicate Element
  const handleDuplicateElement = (id: string) => {
    const elToDup = design.elements.find((el) => el.id === id);
    if (!elToDup) return;
    const newId = `el-${Date.now()}`;
    const duplicated: CanvasElement = {
      ...elToDup,
      id: newId,
      x: Math.min(design.canvas.width - elToDup.width, elToDup.x + 15),
      y: Math.min(design.canvas.height - elToDup.height, elToDup.y + 15),
      isLocked: false,
    };
    updateDesign((prev) => ({
      ...prev,
      elements: [...prev.elements, duplicated],
    }));
    setSelectedElementId(newId);
  };

  // Layer Ordering Handlers
  const handleBringToFront = (id: string) => {
    updateDesign((prev) => {
      const idx = prev.elements.findIndex((e) => e.id === id);
      if (idx === -1 || idx === prev.elements.length - 1) return prev;
      const el = prev.elements[idx];
      const rest = prev.elements.filter((e) => e.id !== id);
      return { ...prev, elements: [...rest, el] };
    });
  };

  const handleSendToBack = (id: string) => {
    updateDesign((prev) => {
      const idx = prev.elements.findIndex((e) => e.id === id);
      if (idx === -1 || idx === 0) return prev;
      const el = prev.elements[idx];
      const rest = prev.elements.filter((e) => e.id !== id);
      return { ...prev, elements: [el, ...rest] };
    });
  };

  const handleBringForward = (id: string) => {
    updateDesign((prev) => {
      const idx = prev.elements.findIndex((e) => e.id === id);
      if (idx === -1 || idx === prev.elements.length - 1) return prev;
      const copy = [...prev.elements];
      const temp = copy[idx];
      copy[idx] = copy[idx + 1];
      copy[idx + 1] = temp;
      return { ...prev, elements: copy };
    });
  };

  const handleSendBackward = (id: string) => {
    updateDesign((prev) => {
      const idx = prev.elements.findIndex((e) => e.id === id);
      if (idx <= 0) return prev;
      const copy = [...prev.elements];
      const temp = copy[idx];
      copy[idx] = copy[idx - 1];
      copy[idx - 1] = temp;
      return { ...prev, elements: copy };
    });
  };

  // Feedback states
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Background Image Upload States
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingBg, setIsUploadingBg] = useState(false);

  // Selected event for assignment
  const [targetEventId, setTargetEventId] = useState<string>(initialEvents[0]?.id || "");

  // Handle Background Image Upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingBg(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadTicketBackgroundAction(formData);

      if (res.success && res.data) {
        updateDesign((prev) => ({
          ...prev,
          backgroundImage: {
            url: res.data.url,
            fit: prev.backgroundImage?.fit || "cover",
            position: prev.backgroundImage?.position || "center",
            overlayColor: prev.backgroundImage?.overlayColor || "#000000",
            overlayOpacity: prev.backgroundImage?.overlayOpacity ?? 0.25,
          },
        }));
        setFeedback({ type: "success", text: "Ticket background uploaded successfully." });
      } else {
        setFeedback({ type: "error", text: res.message || "Failed to upload image." });
      }
    } catch {
      setFeedback({ type: "error", text: "Network error during background upload." });
    } finally {
      setIsUploadingBg(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const handleRemoveBg = () => {
    updateDesign((prev) => ({
      ...prev,
      backgroundImage: undefined,
    }));
    setFeedback({ type: "success", text: "Background image removed." });
    setTimeout(() => setFeedback(null), 3000);
  };

  // Update design with undo/redo support
  const updateDesign = (updater: (prev: TicketDesignData) => TicketDesignData) => {
    setDesign((prev) => {
      const next = updater(prev);
      const newHistory = history.slice(0, historyIdx + 1);
      newHistory.push(next);
      if (newHistory.length > 25) newHistory.shift();
      setHistory(newHistory);
      setHistoryIdx(newHistory.length - 1);
      return next;
    });
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      setHistoryIdx(historyIdx - 1);
      setDesign(history[historyIdx - 1]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      setHistoryIdx(historyIdx + 1);
      setDesign(history[historyIdx + 1]);
    }
  };

  // Keyboard navigation for canvas editor (Accessibility Requirement)
  useEffect(() => {
    if (editorMode !== "visual" || !selectedElementId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept arrow keys or typing if user is focused inside an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;

        updateDesign((prev) => ({
          ...prev,
          elements: prev.elements.map((el) => {
            if (el.id !== selectedElementId) return el;
            let nx = el.x;
            let ny = el.y;
            if (e.key === "ArrowLeft") nx = Math.max(0, el.x - step);
            if (e.key === "ArrowRight") nx = Math.min(prev.canvas.width - el.width, el.x + step);
            if (e.key === "ArrowUp") ny = Math.max(0, el.y - step);
            if (e.key === "ArrowDown") ny = Math.min(prev.canvas.height - el.height, el.y + step);
            return { ...el, x: nx, y: ny };
          }),
        }));
      }

      if (e.key === "Delete" || (e.key === "Backspace" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        handleDeleteElement(selectedElementId);
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicateElement(selectedElementId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editorMode, selectedElementId]);

  // Handle Save Draft
  const handleSaveDraft = async () => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveTemplateDraftAction({
        templateId: selectedTemplateId,
        designData: design,
      });
      if (res.success) {
        setFeedback({ type: "success", text: "Draft design changes saved." });
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    } catch {
      setFeedback({ type: "error", text: "Unexpected network error while saving draft." });
    } finally {
      setIsSaving(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Handle Publish Immutable Version
  const handlePublish = async () => {
    setIsPublishing(true);
    setFeedback(null);
    try {
      const res = await publishTemplateVersionAction({
        templateId: selectedTemplateId,
        designData: design,
      });
      if (res.success && res.data) {
        setActiveVersionNumber(res.data.versionNumber);
        setFeedback({
          type: "success",
          text: `Immutable Version ${res.data.versionNumber} published. Existing passes remain locked to their issuance version.`,
        });
      } else {
        setFeedback({ type: "error", text: res.message || "Failed to publish version." });
      }
    } catch {
      setFeedback({ type: "error", text: "Failed to publish template version." });
    } finally {
      setIsPublishing(false);
      setTimeout(() => setFeedback(null), 6000);
    }
  };

  // Handle Assign to Event
  const handleAssignToEvent = async () => {
    if (!targetEventId) {
      setFeedback({ type: "error", text: "Please select an event to assign this template." });
      return;
    }
    setIsAssigning(true);
    setFeedback(null);
    try {
      // Automatically publish current design version first so assigned event gets latest changes
      let versionToAssign: string | null = null;
      const pubRes = await publishTemplateVersionAction({
        templateId: selectedTemplateId,
        designData: design,
        notes: "Auto-published version on event assignment",
      });

      if (pubRes.success && pubRes.data?.versionId) {
        versionToAssign = pubRes.data.versionId;
        setActiveVersionNumber(pubRes.data.versionNumber);
      } else {
        const tplRes = await getTicketTemplateAction(selectedTemplateId);
        if (tplRes.success && tplRes.data?.versions?.length) {
          versionToAssign = tplRes.data.versions[tplRes.data.versions.length - 1].id;
        }
      }

      if (!versionToAssign) {
        setFeedback({
          type: "error",
          text: pubRes.message || "Unable to publish or resolve a template version to assign.",
        });
        return;
      }

      const res = await assignEventTemplateAction({
        eventId: targetEventId,
        templateVersionId: versionToAssign,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          text: "Ticket design successfully assigned to event. Attendees will receive this exact pass.",
        });
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    } catch {
      setFeedback({ type: "error", text: "Failed to assign template." });
    } finally {
      setIsAssigning(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  // Selected element helper
  const selectedElement = useMemo(
    () => design.elements.find((el) => el.id === selectedElementId),
    [design.elements, selectedElementId]
  );

  const [isExportingSvg, setIsExportingSvg] = useState(false);

  const handleExportSvg = async () => {
    setIsExportingSvg(true);
    try {
      const svg = await generateUnifiedTicketSvg({
        design,
        event: {
          title: sampleData.eventTitle,
          category: sampleData.category,
          venue: sampleData.venue,
          venueMode: "in-person",
          startDate: sampleData.startDate,
        },
        attendee: {
          name: sampleData.attendeeName,
          ticketNumber: sampleData.ticketNumber,
          teamName: sampleData.teamName,
        },
      });

      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const currentTemplate = templates.find((t) => t.id === selectedTemplateId);
      const rawName = currentTemplate?.slug || currentTemplate?.name || "ticket-template";
      const safeSlug =
        rawName
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .replace(/^-+|-+$/g, "") || "ticket-template";
      a.download = `${safeSlug}.svg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setFeedback({ type: "success", text: "Ticket template SVG exported successfully." });
    } catch {
      setFeedback({ type: "error", text: "Failed to export ticket SVG." });
    } finally {
      setIsExportingSvg(false);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  const handleAddElement = (bindingKey: any, defaultText: string) => {
    const newId = `el-${Date.now()}`;
    const newEl: CanvasElement = {
      id: newId,
      type: "text",
      x: 60,
      y: 60,
      width: 280,
      height: 36,
      zIndex: 2,
      isLocked: false,
      bindingKey,
      text: defaultText,
      fontSize: bindingKey === "event_title" ? 24 : 14,
      fontWeight: bindingKey === "event_title" ? "bold" : "medium",
      color: design.theme.textColor || "#172033",
      alignment: "left",
    };

    updateDesign((prev) => ({
      ...prev,
      elements: [...prev.elements, newEl],
    }));
    setSelectedElementId(newId);
  };

  const handleDeleteElement = (id: string) => {
    updateDesign((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== id),
    }));
    if (selectedElementId === id) {
      setSelectedElementId(null);
    }
  };

  const handleAlignSelectedElement = (action: AlignmentAction) => {
    if (!selectedElement || selectedElement.isLocked) return;
    const stubW = design.stub?.stubWidth || 240;
    const contentMaxX =
      design.stub?.perforationPosition === "right"
        ? Math.max(300, (design.canvas.width || 800) - stubW)
        : design.canvas.width || 800;
    const { x, y } = alignElementToCanvas({
      x: selectedElement.x,
      y: selectedElement.y,
      width: selectedElement.width,
      height: selectedElement.height,
      action,
      canvasWidth: design.canvas.width || 800,
      canvasHeight: design.canvas.height || 380,
      safeMargin: 28,
      contentMaxX,
    });
    updateDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === selectedElement.id ? { ...el, x, y } : el)),
    }));
  };

  const handleNudgeSelectedElement = (dx: number, dy: number) => {
    if (!selectedElement || selectedElement.isLocked) return;
    const nextX = Math.max(0, Math.min((design.canvas.width || 800) - selectedElement.width, selectedElement.x + dx));
    const nextY = Math.max(0, Math.min((design.canvas.height || 380) - selectedElement.height, selectedElement.y + dy));
    updateDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        el.id === selectedElement.id ? { ...el, x: nextX, y: nextY } : el
      ),
    }));
  };

  const selectedElementContrast = useMemo(() => {
    if (!selectedElement || !selectedElement.color) return null;
    const effectiveBg = design.backgroundImage?.url
      ? blendHexColors(
          design.theme.background || "#111315",
          design.backgroundImage.overlayColor || "#000000",
          design.backgroundImage.overlayOpacity ?? 0.4
        )
      : design.theme.background || "#111315";
    return evaluateContrast(selectedElement.color, effectiveBg);
  }, [selectedElement, design.theme.background, design.backgroundImage]);

  useStudioKeyboard({
    enabled: editorMode === "visual",
    hasSelection: Boolean(selectedElement),
    isSelectedLocked: Boolean(selectedElement?.isLocked),
    onNudge: handleNudgeSelectedElement,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onDuplicate: () => selectedElement && handleDuplicateElement(selectedElement.id),
    onDelete: () => selectedElement && handleDeleteElement(selectedElement.id),
    onDeselect: () => setSelectedElementId(null),
  });

  return (
    <div className="flex flex-col space-y-5 pb-12 text-[#172033]">
      {/* Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        kicker="SKETCHHUB WORKSPACE / FORM GENERATOR & PASS STUDIO"
        icon={<Ticket className="h-7 w-7 sm:h-8 sm:w-8 stroke-[2.2]" />}
        title="Ticket & Pass Studio"
        showAccentDash={false}
        description="Create personalized event passes, customize visual themes, and publish immutable template versions."
        className="[&>div>div:first-child>p]:hidden sm:[&>div>div:first-child>p]:block"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFDF7] border border-[#172033]/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#172033]">
            <span className="h-2 w-2 rounded-full bg-[#22A06B]" />
            v{activeVersionNumber} PUBLISHED
          </span>
        }
        action={
          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap sm:flex-wrap w-full sm:w-auto overflow-x-auto sm:overflow-visible">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportSvg}
              disabled={isExportingSvg}
              className="rounded-xl h-9 sm:h-10 px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-bold gap-1 sm:gap-1.5 border-[#172033]/15 bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] shrink-0 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#172033]" />
              <span>Export SVG</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveDraft}
              disabled={isSaving}
              className="rounded-xl h-9 sm:h-10 px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-bold gap-1 sm:gap-1.5 border-[#172033]/15 bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] shrink-0 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5 text-[#172033]" />
              <span>{isSaving ? "Saving..." : "Save Draft"}</span>
            </Button>

            <Button
              variant="default"
              size="sm"
              onClick={handlePublish}
              disabled={isPublishing}
              className="rounded-xl h-9 sm:h-10 px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-bold gap-1 sm:gap-1.5 bg-[#172033] text-[#FFFDF7] hover:bg-[#222E46] shrink-0 whitespace-nowrap"
            >
              <Rocket className="h-3.5 w-3.5 text-[#FFFDF7]" />
              <span>{isPublishing ? "Publishing..." : "Publish Version"}</span>
            </Button>
          </div>
        }
      />

      {/* Database Schema Notice Banner */}
      {initialError && (
        <div className="p-4 rounded-2xl bg-[#FEFCE8] border border-[#E5C200] text-[#854D0E] flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-[#CA8A04] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-bold text-[#172033]">Database Schema Notice</div>
            <div>{initialError}</div>
            <div className="text-[11px] text-[#5C6475] pt-0.5">
              The connected database requires Migration 00007. When ready to synchronize remote Supabase, run:{" "}
              <code className="bg-[#FFFDF7] border border-[#DDD6C5] px-1.5 py-0.5 rounded text-[#172033] font-mono">
                npx supabase db push
              </code>
            </div>
          </div>
        </div>
      )}

      {/* Notification Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 transition-all ${
            feedback.type === "success"
              ? "bg-[#ECFDF5] text-[#065F46] border border-[#BBF7D0]"
              : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Studio Navigation & Mode Selector Sub-Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 -mx-1 px-1 w-full sm:w-auto">
          <MemphisFilterPill
            active={editorMode === "customizer"}
            icon={<Sliders className="h-3.5 w-3.5" />}
            onClick={() => setEditorMode("customizer")}
            className="py-2 px-3.5 sm:px-4 shrink-0 whitespace-nowrap"
          >
            Template Customizer
          </MemphisFilterPill>

          <MemphisFilterPill
            active={editorMode === "visual"}
            icon={<Layers className="h-3.5 w-3.5" />}
            onClick={() => setEditorMode("visual")}
            className="py-2 px-3.5 sm:px-4 shrink-0 whitespace-nowrap"
          >
            Visual Canvas Editor
          </MemphisFilterPill>

          <MemphisFilterPill
            active={editorMode === "preview"}
            icon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => setEditorMode("preview")}
            className="py-2 px-3.5 sm:px-4 shrink-0 whitespace-nowrap"
          >
            Omnichannel Previews
          </MemphisFilterPill>

          <span className="hidden xl:inline-block h-6 w-px bg-[#DDD6C5] mx-1.5" />
        </div>

        {/* Real-Event Live Context & Editorial Preset Bar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full sm:w-auto">
          {initialEvents.length > 0 && (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-[#5C6475] font-semibold hidden sm:inline">
                Event Preview:
              </span>
              <div className="flex-1 min-w-0 sm:flex-none sm:w-48">
                <CustomSelect
                  options={initialEvents.map((ev) => ({
                    value: ev.id,
                    label: ev.title,
                  }))}
                  value={contextEventId}
                  onChange={(val) => handleSelectContextEvent(val)}
                  placeholder="Select Event..."
                />
              </div>
              <button
                type="button"
                disabled={isMatchingPalette}
                onClick={handleMatchEventPosterPalette}
                className="text-xs font-bold px-3 sm:px-3.5 py-2 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6] transition-colors flex items-center gap-1.5 disabled:opacity-50 shrink-0 whitespace-nowrap"
                title="Extract palette from selected event poster"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#E5B800]" />
                <span>{isMatchingPalette ? "Matching..." : "Match Poster"}</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="text-xs text-[#5C6475] font-semibold hidden sm:inline">
              Preset:
            </span>
            <div className="w-full sm:w-60">
              <CustomSelect
                options={[
                  {
                    value: "petal-pop-memphis",
                    label: "Memphis — Editorial Ivory & Sunburst",
                  },
                  ...TICKET_STUDIO_PRESETS.map((p) => ({
                    value: p.id,
                    label: `${p.name} — ${p.tagline}`,
                  })),
                ]}
                value={selectedPresetId}
                placeholder="Choose Preset..."
                onChange={(val) => {
                  setSelectedPresetId(val);
                  if (val === "petal-pop-memphis") {
                    updateDesign(() => STARTER_TEMPLATES["petal-pop-memphis"]);
                    return;
                  }
                  const v2Preset = TICKET_STUDIO_PRESETS.find((p) => p.id === val);
                  if (v2Preset) {
                    const isLightPreset =
                      evaluateContrast("#111315", v2Preset.design.theme.background).ratio >= 7;
                    updateDesign((prev) => ({
                      ...v2Preset.design,
                      backgroundImage: prev.backgroundImage
                        ? isLightPreset
                          ? {
                              ...prev.backgroundImage,
                              overlayColor: "#FFFFFF",
                              overlayOpacity: Math.max(prev.backgroundImage.overlayOpacity ?? 0.65, 0.78),
                            }
                          : {
                              ...prev.backgroundImage,
                              overlayColor: "#000000",
                              overlayOpacity: Math.max(prev.backgroundImage.overlayOpacity ?? 0.4, 0.45),
                            }
                        : undefined,
                      elements: v2Preset.design.elements.length > 0 ? v2Preset.design.elements : prev.elements,
                    }));
                    return;
                  }
                  const legacy = STARTER_TEMPLATES[val];
                  if (legacy) updateDesign(() => legacy);
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Studio Body */}
      {editorMode === "customizer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Controls Panel */}
          <div className="lg:col-span-4 space-y-5">
            {/* Color Palette & Atmosphere Card */}
            <MemphisCard className="p-4 sm:p-6 overflow-visible">
              {/* Top-right Sunburst Yellow + Cobalt Blue Memphis Corner Accent */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none rounded-2xl" aria-hidden="true">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 84 84"
                  fill="none"
                  className="pointer-events-none absolute top-0 right-0 h-16 w-16 select-none"
                >
                  <path d="M 10 0 A 74 74 0 0 0 84 74 L 84 0 Z" fill="#FFD600" />
                  <path d="M 38 22 A 46 46 0 0 1 84 68 L 84 74 A 74 74 0 0 1 38 22 Z" fill="#1769E8" />
                  <path d="M 84 22 A 48 48 0 0 0 36 70 L 84 70 Z" fill="#1769E8" />
                </svg>
              </div>

              <div className="relative z-10 flex items-center gap-2.5 pb-4">
                <Palette className="h-5 w-5 text-[#172033] stroke-[2.2]" />
                <h2 className="text-[15px] font-extrabold text-[#172033]">
                  Color Palette &amp; Atmosphere
                </h2>
              </div>

              <div className="relative z-10 space-y-3.5 text-xs [&_.color-picker-field>label]:text-[10.5px] [&_.color-picker-field>label]:font-bold [&_.color-picker-field>label]:tracking-[0.06em] [&_.color-picker-field>label]:text-[#5C6475] [&_.color-picker-field>button]:bg-[#FFFDF7] [&_.color-picker-field>button]:border-[#DDD6C5] [&_.color-picker-field>button]:rounded-xl [&_.color-picker-field>button]:py-2.5 [&_.color-picker-field>button]:px-3 [&_.color-picker-field>button]:text-[#172033]">
                {/* Accent Color */}
                <ColorPickerField
                  label="Accent Color"
                  value={design.theme.accent}
                  onChange={(hex) =>
                    updateDesign((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, accent: hex },
                    }))
                  }
                />

                {/* Surface Base */}
                <ColorPickerField
                  label="Surface Base"
                  value={design.theme.surface}
                  onChange={(hex) =>
                    updateDesign((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, surface: hex },
                    }))
                  }
                />

                {/* Text Color */}
                <ColorPickerField
                  label="Text Color"
                  value={design.theme.textColor || "#1C1917"}
                  onChange={(hex) =>
                    updateDesign((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, textColor: hex },
                    }))
                  }
                />

                {/* Background Color */}
                <ColorPickerField
                  label="Background Color"
                  value={design.theme.background || "#FAF8F3"}
                  onChange={(hex) =>
                    updateDesign((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, background: hex },
                    }))
                  }
                />

                {/* Border Color */}
                <ColorPickerField
                  label="Border Color"
                  value={design.theme.borderColor || "#E7E0D3"}
                  onChange={(hex) =>
                    updateDesign((prev) => ({
                      ...prev,
                      theme: { ...prev.theme, borderColor: hex },
                    }))
                  }
                />

                <div className="pt-1 relative z-20">
                  <label className="text-[10.5px] font-bold tracking-[0.06em] text-[#5C6475] uppercase block mb-1.5">
                    Typography Mode
                  </label>
                  <CustomSelect
                    options={[
                      { value: "cinematic", label: "Cinematic Display (Bold Editorial)" },
                      { value: "sans", label: "Modern Geometric Sans" },
                      { value: "mono", label: "Cyber Monospace Terminal" },
                      { value: "serif", label: "Classic Formal Serif" },
                    ]}
                    value={design.theme.fontFamily}
                    onChange={(val) =>
                      updateDesign((prev) => ({
                        ...prev,
                        theme: { ...prev.theme, fontFamily: val as TicketDesignData["theme"]["fontFamily"] },
                      }))
                    }
                    searchable={false}
                  />
                </div>
              </div>
            </MemphisCard>

            {/* Ticket Background Settings */}
            <MemphisCard className="p-4 sm:p-6 overflow-visible">
              <div className="flex items-center justify-between pb-3">
                <span className="text-sm font-extrabold text-[#172033] flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-[#1769E8]" />
                  Ticket Background
                </span>
                {design.backgroundImage && (
                  <Badge variant="outline" className="text-[10px] text-[#1769E8] bg-[#DBEAFE] border-[#93C5FD]">
                    Active Image
                  </Badge>
                )}
              </div>
              <div className="space-y-4 text-xs">
                {/* Upload Action */}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleImageUpload}
                />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isUploadingBg}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 rounded-xl text-xs font-bold h-9 flex items-center justify-center gap-2 bg-[#FFFDF7] border-[#DDD6C5] text-[#172033] hover:bg-[#FAF4E6]"
                  >
                    {isUploadingBg ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        <span>{design.backgroundImage ? "Replace Image" : "Upload Image"}</span>
                      </>
                    )}
                  </Button>

                  {design.backgroundImage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveBg}
                      title="Remove background image"
                      className="h-9 px-2.5 text-[#F04438] hover:text-[#D92D20] hover:bg-[#FEF2F2] rounded-xl"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <p className="text-[11px] text-[#5C6475]">
                  PNG, JPEG, WebP up to 5MB. Verified server-side.
                </p>

                {design.backgroundImage && (
                  <div className="space-y-3 pt-2 border-t border-[#E8E1D1]">
                    {/* Fit Mode */}
                    <div>
                      <label className="text-[10.5px] font-bold text-[#5C6475] uppercase block mb-1.5">
                        Image Fit
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateDesign((prev) => ({
                              ...prev,
                              backgroundImage: {
                                ...prev.backgroundImage!,
                                fit: "cover",
                              },
                            }))
                          }
                          className={`py-1.5 px-3 text-xs font-bold rounded-xl border text-center transition-colors ${
                            design.backgroundImage.fit === "cover"
                              ? "border-[#E5C200] bg-[#FFD600] text-[#172033]"
                              : "border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          }`}
                        >
                          Cover / Fill
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDesign((prev) => ({
                              ...prev,
                              backgroundImage: {
                                ...prev.backgroundImage!,
                                fit: "contain",
                              },
                            }))
                          }
                          className={`py-1.5 px-3 text-xs font-bold rounded-xl border text-center transition-colors ${
                            design.backgroundImage.fit === "contain"
                              ? "border-[#E5C200] bg-[#FFD600] text-[#172033]"
                              : "border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          }`}
                        >
                          Contain / Fit
                        </button>
                      </div>
                    </div>

                    {/* Position */}
                    <div>
                      <label className="text-[10.5px] font-bold text-[#5C6475] uppercase block mb-1.5">
                        Alignment Position
                      </label>
                      <CustomSelect
                        options={[
                          { value: "center", label: "Center" },
                          { value: "top", label: "Top" },
                          { value: "bottom", label: "Bottom" },
                          { value: "left", label: "Left" },
                          { value: "right", label: "Right" },
                          { value: "top-left", label: "Top Left" },
                          { value: "top-right", label: "Top Right" },
                          { value: "bottom-left", label: "Bottom Left" },
                          { value: "bottom-right", label: "Bottom Right" },
                        ]}
                        value={design.backgroundImage.position || "center"}
                        onChange={(val) =>
                          updateDesign((prev) => ({
                            ...prev,
                            backgroundImage: {
                              ...prev.backgroundImage!,
                              position: val as NonNullable<TicketDesignData["backgroundImage"]>["position"],
                            },
                          }))
                        }
                        searchable={false}
                      />
                    </div>

                    {/* Contrast Overlay Color & Opacity */}
                    <div>
                      <div className="mb-2">
                        <ColorPickerField
                          label="Readability Contrast Overlay"
                          value={design.backgroundImage.overlayColor || "#000000"}
                          onChange={(hex) =>
                            updateDesign((prev) => ({
                              ...prev,
                              backgroundImage: {
                                ...prev.backgroundImage!,
                                overlayColor: hex,
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[#5C6475]">
                          <span>Dimming Opacity</span>
                          <span className="font-mono font-bold text-[#172033]">
                            {Math.round((design.backgroundImage.overlayOpacity ?? 0.25) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="0.95"
                          step="0.05"
                          value={design.backgroundImage.overlayOpacity ?? 0.25}
                          onChange={(e) =>
                            updateDesign((prev) => ({
                              ...prev,
                              backgroundImage: {
                                ...prev.backgroundImage!,
                                overlayOpacity: parseFloat(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#1769E8] h-1.5 bg-[#EFE9DA] rounded-lg cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </MemphisCard>

            {/* Perforated Stub Settings */}
            <MemphisCard className="p-5 sm:p-6">
              <div className="pb-3 flex items-center gap-2 text-sm font-extrabold text-[#172033]">
                <Scissors className="h-4 w-4 text-[#172033]" />
                Perforated Admission Stub
              </div>
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="text-[10.5px] font-bold text-[#5C6475] uppercase block mb-1.5">
                    Stub Badge Title
                  </label>
                  <input
                    type="text"
                    value={design.stub.badgeText}
                    onChange={(e) =>
                      updateDesign((prev) => ({
                        ...prev,
                        stub: { ...prev.stub, badgeText: e.target.value },
                      }))
                    }
                    className="w-full text-xs font-semibold px-3 py-2 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-[#5C6475] uppercase block mb-1.5">
                    Perforation Position
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDesign((prev) => ({
                          ...prev,
                          stub: { ...prev.stub, perforationPosition: "right" },
                        }))
                      }
                      className={`py-2 px-3 text-xs font-bold rounded-xl border text-center transition-colors ${
                        design.stub.perforationPosition === "right"
                          ? "border-[#E5C200] bg-[#FFD600] text-[#172033]"
                          : "border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                      }`}
                    >
                      Right Side Stub
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDesign((prev) => ({
                          ...prev,
                          stub: { ...prev.stub, perforationPosition: "none" },
                        }))
                      }
                      className={`py-2 px-3 text-xs font-bold rounded-xl border text-center transition-colors ${
                        design.stub.perforationPosition === "none"
                          ? "border-[#E5C200] bg-[#FFD600] text-[#172033]"
                          : "border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                      }`}
                    >
                      Seamless Card
                    </button>
                  </div>
                </div>
              </div>
            </MemphisCard>

            {/* Event Assignment Card */}
            <MemphisCard className="p-4 sm:p-6 overflow-visible">
              <div className="pb-3 flex items-center gap-2 text-sm font-extrabold text-[#172033]">
                <Calendar className="h-4 w-4 text-[#22A06B]" />
                Assign to Operational Event
              </div>
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="text-[10.5px] font-bold text-[#5C6475] uppercase block mb-1.5">
                    Target Event
                  </label>
                  <CustomSelect
                    options={initialEvents.map((ev) => ({
                      value: ev.id,
                      label: `${ev.title} (${ev.lifecycle})`,
                    }))}
                    value={targetEventId}
                    onChange={(val) => setTargetEventId(val)}
                    placeholder="Select target event..."
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleAssignToEvent}
                  disabled={isAssigning}
                  className="w-full rounded-xl text-xs font-bold h-9 bg-[#172033] text-[#FFFDF7] border-[#172033] hover:bg-[#222E46] hover:text-[#FFFDF7]"
                >
                  {isAssigning ? "Linking..." : "Confirm Event Assignment"}
                </Button>
              </div>
            </MemphisCard>
          </div>

          {/* Right Live Synthetic Preview Card */}
          <div className="lg:col-span-8 space-y-4">
            <MemphisCard className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-black text-[#172033] uppercase tracking-wider">
                    Live Synthetic Preview
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#FFD600] border border-[#E5C200] px-3 py-0.5 text-[11px] font-bold text-[#172033]">
                    Sample Data Bound
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <CustomSwitch
                    checked={!showSyntheticData}
                    onChange={(checked) => setShowSyntheticData(!checked)}
                    label="Show Variable Keys"
                    className="flex-row-reverse items-center gap-2.5"
                  />
                </div>
              </div>

              {/* Rendered Editorial Ticket Card */}
              <div className="py-4 sm:py-6 px-2 sm:px-4 rounded-2xl bg-[#FAF6EC]/60 border border-[#E8E1D1] flex items-center justify-center overflow-x-auto">
                <RenderedTicketCard
                  design={design}
                  showSyntheticData={showSyntheticData}
                  sampleData={sampleData}
                />
              </div>
            </MemphisCard>

            {/* Security Guarantee Note */}
            <MemphisCard className="p-4 flex items-start gap-3 text-xs text-[#5C6475]">
              <ShieldCheck className="h-5 w-5 text-[#22A06B] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#172033] block mb-0.5 font-extrabold">
                  Version History &amp; Immutability
                </strong>
                When an organizer publishes a template, a permanent frozen version is stored. Already-issued participant passes can never be unexpectedly distorted or broken by future template edits.
              </div>
            </MemphisCard>
          </div>
        </div>
      )}

      {/* Visual Canvas Editor Mode */}
      {editorMode === "visual" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Canvas Tools Toolbar */}
          <div className="lg:col-span-12 flex items-center justify-between p-3 sm:p-3.5 bg-[#FFFDF7] rounded-2xl border border-[#DDD6C5] shadow-none flex-wrap gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                className="h-8 w-8 p-0 text-[#172033] hover:bg-[#FAF4E6]"
                title="Undo"
              >
                <Undo2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRedo}
                disabled={historyIdx >= history.length - 1}
                className="h-8 w-8 p-0 text-[#172033] hover:bg-[#FAF4E6]"
                title="Redo"
              >
                <Redo2 className="h-4 w-4" />
              </Button>
              <div className="h-5 w-px bg-[#DDD6C5] mx-1" />

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoomLevel((z) => Math.max(0.6, z - 0.1))}
                className="h-8 w-8 p-0 text-[#172033] hover:bg-[#FAF4E6]"
                title="Zoom Out"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <span className="text-xs font-mono font-bold text-[#172033] px-1">
                {Math.round(zoomLevel * 100)}%
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoomLevel((z) => Math.min(1.4, z + 0.1))}
                className="h-8 w-8 p-0 text-[#172033] hover:bg-[#FAF4E6]"
                title="Zoom In"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoomLevel(1)}
                className="h-8 text-xs font-bold text-[#172033] hover:bg-[#FAF4E6] px-2"
              >
                Reset Zoom
              </Button>
              <div className="h-5 w-px bg-[#DDD6C5] mx-1" />

              {/* Quick Add Dynamic Fields */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("attendee_name", "Participant Name")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Attendee Name
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("event_title", "Event Title")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Event Name
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("ticket_number", "TKT-2026-0001")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Ticket ID
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("venue", "Event Venue Hall")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Venue
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("start_date", "Event Date & Time")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Date
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddElement("custom", "Custom Notice")}
                  className="h-8 text-[11px] font-bold px-2.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                >
                  <Plus className="h-3 w-3 mr-1 text-[#F04438]" />
                  Custom
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5C6475] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showSafeMargins}
                  onChange={(e) => setShowSafeMargins(e.target.checked)}
                  className="rounded border-[#DDD6C5] accent-[#1769E8]"
                />
                <span>Safe Print Margins</span>
              </label>
              <button
                type="button"
                onClick={() => setShowSyntheticData(!showSyntheticData)}
                className="text-xs font-bold px-3 py-1.5 rounded-full border border-[#DDD6C5] bg-[#FFF9EF] text-[#172033] hover:bg-[#FAF4E6] transition-colors"
              >
                {showSyntheticData ? "Show Variable Keys" : "Show Sample Data"}
              </button>
            </div>
          </div>

          {/* Interactive Canvas Workspace (Warm-Ivory Memphis Dot-Grid Artboard) */}
          <div
            className="lg:col-span-8 p-4 sm:p-8 bg-[#FFF9EF] rounded-2xl border border-[#DDD6C5] flex flex-col items-center justify-center gap-4 overflow-x-auto min-h-[460px] sm:min-h-[500px]"
            style={{
              backgroundImage: "radial-gradient(#D8D0BE 1.25px, transparent 1.25px)",
              backgroundSize: "18px 18px",
            }}
          >
            {selectedElement && (
              <FloatingAlignBar
                elementLabel={selectedElement.bindingKey ? `{{${selectedElement.bindingKey}}}` : "Custom Layer"}
                x={selectedElement.x}
                y={selectedElement.y}
                width={selectedElement.width}
                height={selectedElement.height}
                isLocked={Boolean(selectedElement.isLocked)}
                contrast={selectedElementContrast}
                onAlign={handleAlignSelectedElement}
                onBringForward={() => handleBringForward(selectedElement.id)}
                onSendBackward={() => handleSendBackward(selectedElement.id)}
                onToggleLock={() =>
                  updateDesign((prev) => ({
                    ...prev,
                    elements: prev.elements.map((el) =>
                      el.id === selectedElement.id ? { ...el, isLocked: !el.isLocked } : el
                    ),
                  }))
                }
                onDuplicate={() => handleDuplicateElement(selectedElement.id)}
                onDelete={() => handleDeleteElement(selectedElement.id)}
                onAutoFixContrast={(suggestedHex) =>
                  updateDesign((prev) => ({
                    ...prev,
                    elements: prev.elements.map((el) =>
                      el.id === selectedElement.id ? { ...el, color: suggestedHex } : el
                    ),
                  }))
                }
              />
            )}
            <div
              style={{
                transform: `scale(${zoomLevel})`,
                transformOrigin: "center center",
                transition: "transform 0.15s ease",
              }}
            >
              <InteractiveCanvas
                design={design}
                selectedElementId={selectedElementId}
                onSelectElement={setSelectedElementId}
                showSafeMargins={showSafeMargins}
                showSyntheticData={showSyntheticData}
                zoomLevel={zoomLevel}
                onUpdateElementPosition={(id, x, y) => {
                  updateDesign((prev) => ({
                    ...prev,
                    elements: prev.elements.map((el) => (el.id === id ? { ...el, x, y } : el)),
                  }));
                }}
                onUpdateElementSize={(id, width, height) => {
                  updateDesign((prev) => ({
                    ...prev,
                    elements: prev.elements.map((el) => (el.id === id ? { ...el, width, height } : el)),
                  }));
                }}
                getElementCurrentText={getElementCurrentText}
                onUpdateElementText={handleUpdateElementText}
                inlineEditingId={inlineEditingId}
                onSetInlineEditingId={setInlineEditingId}
              />
            </div>
          </div>

          {/* Element Inspector Panel */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] shadow-none overflow-visible">
              <CardHeader className="pb-3 pt-5 px-5 border-b border-[#E8E1D1]">
                <CardTitle className="text-sm font-extrabold text-[#172033] flex items-center justify-between gap-2">
                  <span>Element Properties</span>
                  <div className="flex items-center gap-1.5">
                    {selectedElement && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDuplicateElement(selectedElement.id)}
                          title="Duplicate element (Ctrl+D)"
                          className="h-7 text-xs font-bold gap-1 px-2 rounded-lg border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Duplicate</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteElement(selectedElement.id)}
                          title="Delete element (Del)"
                          className="h-7 text-xs font-bold text-[#F04438] hover:text-[#D92D20] hover:bg-[#FEE2E2]/60 gap-1 px-2 rounded-lg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </Button>
                      </>
                    )}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 py-4 space-y-4 text-xs">
                {selectedElement ? (
                  <>
                    {/* Primary Text Content / Preview Value Input */}
                    <div className="space-y-1.5 p-3 rounded-xl bg-[#FFFBE6] border border-[#E5D7A0]">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="element-text-input"
                          className="text-[11px] font-extrabold text-[#172033] uppercase flex items-center gap-1.5"
                        >
                          <Type className="h-3.5 w-3.5 text-[#1769E8]" />
                          <span>{selectedElement.bindingKey ? "Preview / Sample Text" : "Text Content"}</span>
                        </label>
                        <Badge
                          variant="outline"
                          className={`text-[9px] uppercase font-bold ${
                            selectedElement.bindingKey
                              ? "text-[#172033] border-[#E5C200] bg-[#FFD600]"
                              : "text-[#1769E8] border-[#93C5FD] bg-[#DBEAFE]"
                          }`}
                        >
                          {selectedElement.bindingKey ? `{{${selectedElement.bindingKey}}}` : "Custom Text"}
                        </Badge>
                      </div>
                      <input
                        id="element-text-input"
                        ref={textInputRef}
                        type="text"
                        value={getElementCurrentText(selectedElement)}
                        onChange={(e) => handleUpdateElementText(selectedElement.id, e.target.value)}
                        placeholder={selectedElement.bindingKey ? "Enter preview value..." : "Enter text content..."}
                        className="w-full text-xs px-2.5 py-2 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] focus:ring-2 focus:ring-[#1769E8]/25 focus:border-[#1769E8] focus:outline-none font-semibold text-[#172033]"
                      />
                      {selectedElement.bindingKey ? (
                        <p className="text-[10px] text-[#5C6475] leading-tight">
                          Live sample value. When tickets are issued to attendees, this is replaced by the actual {selectedElement.bindingKey.replace(/_/g, " ")}.
                        </p>
                      ) : (
                        <p className="text-[10px] text-[#5C6475] leading-tight">
                          Static text displayed on every ticket. Supports full backspace, delete, and special characters.
                        </p>
                      )}
                    </div>

                    {/* Dynamic Variable Binding Selector */}
                    <div>
                      <span className="text-[11px] font-bold text-[#5C6475] uppercase block mb-1.5">
                        Dynamic Field Binding
                      </span>
                      <CustomSelect
                        options={[
                          { value: "custom", label: "No Dynamic Binding (Custom Static Text)" },
                          { value: "event_title", label: "event_title (Event Title)" },
                          { value: "attendee_name", label: "attendee_name (Attendee Name)" },
                          { value: "ticket_number", label: "ticket_number (Ticket ID)" },
                          { value: "venue", label: "venue (Venue / Location)" },
                          { value: "start_date", label: "start_date (Event Date & Time)" },
                          { value: "team_name", label: "team_name (Team / Organization)" },
                          { value: "category", label: "category (Category / Tier)" },
                          { value: "status", label: "status (Ticket Status)" },
                        ]}
                        value={selectedElement.bindingKey || "custom"}
                        onChange={(val) => {
                          const nextBinding =
                            val === "custom" ? undefined : (val as CanvasElement["bindingKey"]);
                          updateDesign((prev) => ({
                            ...prev,
                            elements: prev.elements.map((el) =>
                              el.id === selectedElement.id ? { ...el, bindingKey: nextBinding } : el
                            ),
                          }));
                        }}
                        searchable={false}
                      />
                    </div>

                    {/* Coordinates (X, Y) */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          X Position (px)
                        </label>
                        <input
                          type="number"
                          value={selectedElement.x}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, x: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2.5 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Y Position (px)
                        </label>
                        <input
                          type="number"
                          value={selectedElement.y}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, y: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2.5 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>
                    </div>

                    {/* Dimensions (Width, Height) */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Width (px)
                        </label>
                        <input
                          type="number"
                          min="20"
                          value={selectedElement.width}
                          onChange={(e) => {
                            const val = Math.max(20, Number(e.target.value));
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, width: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2.5 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Height (px)
                        </label>
                        <input
                          type="number"
                          min="16"
                          value={selectedElement.height}
                          onChange={(e) => {
                            const val = Math.max(16, Number(e.target.value));
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, height: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2.5 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>
                    </div>

                    {/* Font Family */}
                    <div>
                      <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                        Font Family (Theme)
                      </label>
                      <CustomSelect
                        options={[
                          { value: "cinematic", label: "Cinematic Display (Bold Editorial)" },
                          { value: "sans", label: "Modern Sans (Inter/Helvetica)" },
                          { value: "mono", label: "Cyber Monospace Terminal" },
                          { value: "serif", label: "Classic Formal Serif" },
                        ]}
                        value={design.theme.fontFamily || "sans"}
                        onChange={(val) => {
                          updateDesign((prev) => ({
                            ...prev,
                            theme: {
                              ...prev.theme,
                              fontFamily: val as TicketDesignData["theme"]["fontFamily"],
                            },
                          }));
                        }}
                        searchable={false}
                      />
                    </div>

                    {/* Font Size & Weight */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Font Size ({selectedElement.fontSize || 16}px)
                        </label>
                        <input
                          type="number"
                          min="8"
                          max="96"
                          value={selectedElement.fontSize || 16}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, fontSize: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2.5 py-2 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Font Weight
                        </label>
                        <CustomSelect
                          options={[
                            { value: "normal", label: "Normal" },
                            { value: "medium", label: "Medium" },
                            { value: "semibold", label: "Semibold" },
                            { value: "bold", label: "Bold" },
                            { value: "extrabold", label: "Extra Bold" },
                          ]}
                          value={selectedElement.fontWeight || "normal"}
                          onChange={(val) => {
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id
                                  ? { ...el, fontWeight: val as CanvasElement["fontWeight"] }
                                  : el
                              ),
                            }));
                          }}
                          searchable={false}
                        />
                      </div>
                    </div>

                    {/* Alignment & Text Color */}
                    <div className="grid grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="text-[11px] font-semibold text-[#5C6475] block mb-1">
                          Alignment
                        </label>
                        <div className="flex rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] p-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              updateDesign((prev) => ({
                                ...prev,
                                elements: prev.elements.map((el) =>
                                  el.id === selectedElement.id ? { ...el, alignment: "left" } : el
                                ),
                              }));
                            }}
                            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center transition-colors ${
                              selectedElement.alignment === "left" || !selectedElement.alignment
                                ? "bg-[#FFD600] text-[#172033] font-bold"
                                : "text-[#5C6475] hover:text-[#172033]"
                            }`}
                          >
                            <AlignLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDesign((prev) => ({
                                ...prev,
                                elements: prev.elements.map((el) =>
                                  el.id === selectedElement.id ? { ...el, alignment: "center" } : el
                                ),
                              }));
                            }}
                            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center transition-colors ${
                              selectedElement.alignment === "center"
                                ? "bg-[#FFD600] text-[#172033] font-bold"
                                : "text-[#5C6475] hover:text-[#172033]"
                            }`}
                          >
                            <AlignCenter className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              updateDesign((prev) => ({
                                ...prev,
                                elements: prev.elements.map((el) =>
                                  el.id === selectedElement.id ? { ...el, alignment: "right" } : el
                                ),
                              }));
                            }}
                            className={`flex-1 py-1.5 rounded-lg flex items-center justify-center transition-colors ${
                              selectedElement.alignment === "right"
                                ? "bg-[#FFD600] text-[#172033] font-bold"
                                : "text-[#5C6475] hover:text-[#172033]"
                            }`}
                          >
                            <AlignRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <ColorPickerField
                          label="Text Color"
                          value={selectedElement.color || "#172033"}
                          onChange={(hex) => {
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, color: hex } : el
                              ),
                            }));
                          }}
                          align="right"
                        />
                      </div>
                    </div>

                    {/* Letter Spacing, Line Height, Rotation */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-[#5C6475] block mb-1">
                          Spacing (px)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="-5"
                          max="20"
                          value={selectedElement.letterSpacing ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, letterSpacing: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-semibold text-[#5C6475] block mb-1">
                          Line Height
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.8"
                          max="3"
                          value={selectedElement.lineHeight ?? 1.2}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, lineHeight: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-semibold text-[#5C6475] block mb-1">
                          Rotation (deg)
                        </label>
                        <input
                          type="number"
                          step="5"
                          min="-180"
                          max="180"
                          value={selectedElement.rotation ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDesign((prev) => ({
                              ...prev,
                              elements: prev.elements.map((el) =>
                                el.id === selectedElement.id ? { ...el, rotation: val } : el
                              ),
                            }));
                          }}
                          className="w-full text-xs font-mono font-semibold px-2 py-1.5 rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033]"
                        />
                      </div>
                    </div>

                    {/* Layer Ordering Controls */}
                    <div className="pt-2 border-t border-[#E8E1D1]">
                      <span className="text-[11px] font-bold text-[#5C6475] uppercase block mb-1.5">
                        Layer Ordering
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleBringToFront(selectedElement.id)}
                          className="h-9 text-[10px] font-bold px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          title="Bring to Front"
                        >
                          <ChevronsUp className="h-3 w-3" />
                          <span className="truncate">To Front</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleBringForward(selectedElement.id)}
                          className="h-9 text-[10px] font-bold px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          title="Bring Forward"
                        >
                          <ArrowUp className="h-3 w-3" />
                          <span className="truncate">Forward</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendBackward(selectedElement.id)}
                          className="h-9 text-[10px] font-bold px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          title="Send Backward"
                        >
                          <ArrowDown className="h-3 w-3" />
                          <span className="truncate">Backward</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleSendToBack(selectedElement.id)}
                          className="h-9 text-[10px] font-bold px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] hover:bg-[#FAF4E6]"
                          title="Send to Back"
                        >
                          <ChevronsDown className="h-3 w-3" />
                          <span className="truncate">To Back</span>
                        </Button>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-[#5C6475] italic text-center py-4">
                    Click an element on the canvas to inspect and configure its attributes.
                  </p>
                )}

                {/* Canvas Layers List */}
                <div className="pt-3 border-t border-[#E8E1D1] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#172033] uppercase tracking-wider">
                      Canvas Elements ({design.elements.length})
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        const newId = `el-custom-${Date.now()}`;
                        const newElement: CanvasElement = {
                          id: newId,
                          type: "text",
                          x: 40,
                          y: 240,
                          width: 220,
                          height: 30,
                          zIndex: design.elements.length + 1,
                          isLocked: false,
                          text: "New Text Element",
                          fontSize: 14,
                          fontWeight: "semibold",
                          color: design.theme.textColor || "#172033",
                          alignment: "left",
                        };
                        updateDesign((prev) => ({
                          ...prev,
                          elements: [...prev.elements, newElement],
                        }));
                        setSelectedElementId(newId);
                      }}
                      className="h-7 text-[11px] font-bold gap-1 px-2.5 rounded-lg text-[#1769E8] hover:bg-[#DBEAFE]/50"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Text</span>
                    </Button>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                    {design.elements.map((el, idx) => {
                      const isSelected = el.id === selectedElementId;
                      const textLabel = getElementCurrentText(el) || el.text || el.bindingKey || "Untitled";
                      return (
                        <div
                          key={el.id}
                          onClick={() => setSelectedElementId(el.id)}
                          className={`flex items-center justify-between px-2.5 py-2 rounded-xl cursor-pointer text-xs transition-colors ${
                            isSelected
                              ? "bg-[#FFFBE6] border border-[#FFD600] text-[#172033] font-bold"
                              : "hover:bg-[#FAF4E6] border border-transparent text-[#5C6475] font-medium"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-mono text-[10px] font-bold text-[#5C6475] w-4">
                              {idx + 1}
                            </span>
                            <span className="truncate max-w-[140px] text-[#172033]">{textLabel}</span>
                          </div>
                          <span className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-[#EFE9DA] text-[#172033]">
                            {el.bindingKey || "static"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Omnichannel Preview Mode */}
      {editorMode === "preview" && (
        <div className="space-y-6">
          <div className="flex items-center gap-2 border-b border-[#E5E7E9]  pb-3">
            <button
              onClick={() => setPreviewTab("ticket")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-2 ${
                previewTab === "ticket"
                  ? "bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] "
                  : "text-[#858B93] "
              }`}
            >
              <Ticket className="h-4 w-4" />
              <span>Cinematic Live Pass</span>
            </button>
            <button
              onClick={() => setPreviewTab("email")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-2 ${
                previewTab === "email"
                  ? "bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] "
                  : "text-[#858B93] "
              }`}
            >
              <Mail className="h-4 w-4" />
              <span>Transactional Email View</span>
            </button>
            <button
              onClick={() => setPreviewTab("print")}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-2 ${
                previewTab === "print"
                  ? "bg-[#E3E5E8] text-[#34383D] border border-[#E5E7E9] "
                  : "text-[#858B93] "
              }`}
            >
              <Printer className="h-4 w-4" />
              <span>Printable A4 / Badge Pass</span>
            </button>
          </div>

          {previewTab === "ticket" && (
            <div className="p-4 sm:p-8 bg-[#FFF9EF] rounded-2xl border border-[#DDD6C5] flex items-center justify-center overflow-x-auto">
              <RenderedTicketCard design={design} showSyntheticData={true} sampleData={sampleData} />
            </div>
          )}

          {previewTab === "email" && (
            <div className="max-w-[600px] mx-auto p-6 bg-white  rounded-3xl border border-[#E5E7E9]  shadow-sm space-y-4">
              <div className="border-b border-[#E5E7E9]  pb-3 text-xs text-[#858B93] ">
                <strong>Subject:</strong> Your Pass for {sampleData.eventTitle || "Sample Event Summit"}
              </div>
              <p className="text-sm">
                Hello <strong>{sampleData.attendeeName || "Sample Attendee"}</strong>,
              </p>
              <p className="text-xs text-[#858B93]  leading-relaxed">
                Your registration is confirmed. Tap the button below when arriving at the venue to present your entry pass. Official vector ticket pass attached to your confirmation.
              </p>
              <div className="p-4 rounded-xl bg-[#111315] text-white text-center space-y-2">
                <span className="text-[10px] font-bold tracking-wider text-amber-400 uppercase">
                  ENTRY PASS
                </span>
                <div className="font-mono text-base font-extrabold text-white">
                  {sampleData.ticketNumber || "TKT-2026-8849-GL"}
                </div>
                <div className="pt-2">
                  <a
                    href="#live-ticket"
                    className="inline-block px-5 py-2.5 rounded-full bg-amber-500 text-black font-bold text-xs shadow-md"
                  >
                    Open Live Ticket &amp; QR
                  </a>
                </div>
              </div>
            </div>
          )}

          {previewTab === "print" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-white  rounded-xl border border-[#E5E7E9] ">
                <div>
                  <div className="font-bold text-sm text-[#34383D] ">Printable Landscape Admission Pass</div>
                  <div className="text-xs text-[#858B93] ">Landscape A4/letter ready. Zero surrounding UI or admin controls when printed.</div>
                </div>
                <Button
                  onClick={() => window.print()}
                  variant="outline"
                  size="sm"
                  className="rounded-xl gap-2 font-semibold text-xs"
                >
                  <Printer className="h-4 w-4" />
                  <span>Print Ticket</span>
                </Button>
              </div>

              <div className="p-4 sm:p-8 bg-[#FFF9EF] rounded-2xl border border-[#DDD6C5] flex items-center justify-center overflow-x-auto">
                <RenderedTicketCard design={design} showSyntheticData={true} sampleData={sampleData} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Subcomponent: Rendered Ticket Preview (Uses Single Unified Ticket Component)
function RenderedTicketCard({
  design,
  showSyntheticData,
  sampleData,
}: {
  design: TicketDesignData;
  showSyntheticData: boolean;
  sampleData?: {
    eventTitle?: string;
    attendeeName?: string;
    ticketNumber?: string;
    venue?: string;
    teamName?: string;
    category?: string;
    status?: string;
  };
}) {
  return (
    <UnifiedTicketCard
      design={design}
      event={{
        title: sampleData?.eventTitle || "Annual Design & Tech Summit 2026",
        category: sampleData?.category || "KEYNOTE & SHOWCASE",
        venue: sampleData?.venue || "University Central Auditorium, Zone 1",
        venueMode: "in-person",
        startDate: "2026-11-21T10:00:00Z",
      }}
      attendee={{
        name: sampleData?.attendeeName || "Aditi Rao",
        ticketNumber: sampleData?.ticketNumber || "TKT-2026-8849-GL",
        teamName: sampleData?.teamName || "CodeCraft Orbit",
        ticketStatus: (sampleData?.status as any) || "active",
        attendanceStatus: "not_attended",
      }}
      qr={{
        type: "synthetic",
      }}
      showVariableKeys={!showSyntheticData}
    />
  );
}

// Subcomponent: Interactive Visual Canvas with Drag-and-Drop, Inline Editing, and Resizing
function InteractiveCanvas({
  design,
  selectedElementId,
  onSelectElement,
  showSafeMargins,
  showSyntheticData,
  zoomLevel = 1,
  onUpdateElementPosition,
  onUpdateElementSize,
  getElementCurrentText,
  onUpdateElementText,
  inlineEditingId,
  onSetInlineEditingId,
}: {
  design: TicketDesignData;
  selectedElementId: string | null;
  onSelectElement: (id: string) => void;
  showSafeMargins: boolean;
  showSyntheticData: boolean;
  zoomLevel?: number;
  onUpdateElementPosition?: (id: string, x: number, y: number) => void;
  onUpdateElementSize?: (id: string, width: number, height: number) => void;
  getElementCurrentText?: (el: CanvasElement) => string;
  onUpdateElementText?: (id: string, text: string) => void;
  inlineEditingId?: string | null;
  onSetInlineEditingId?: (id: string | null) => void;
}) {
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ startMouseX: number; startMouseY: number; startElX: number; startElY: number } | null>(null);
  const [activeGuides, setActiveGuides] = useState<SnapGuide[]>([]);

  const handleElementMouseDown = (e: React.MouseEvent, el: CanvasElement) => {
    e.stopPropagation();
    onSelectElement(el.id);
    if (!onUpdateElementPosition || el.isLocked) return;

    isDraggingRef.current = true;
    dragStartRef.current = {
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      startElX: el.x,
      startElY: el.y,
    };

    const stubW = design.stub?.stubWidth || 240;
    const contentMaxX =
      design.stub?.perforationPosition === "right"
        ? Math.max(300, design.canvas.width - stubW)
        : design.canvas.width;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current || !dragStartRef.current) return;
      const dx = (moveEvent.clientX - dragStartRef.current.startMouseX) / zoomLevel;
      const dy = (moveEvent.clientY - dragStartRef.current.startMouseY) / zoomLevel;

      const rawX = dragStartRef.current.startElX + dx;
      const rawY = dragStartRef.current.startElY + dy;

      const snap = computeSmartSnaps({
        active: { id: el.id, x: rawX, y: rawY, width: el.width, height: el.height },
        siblings: design.elements.map((s) => ({
          id: s.id,
          x: s.x,
          y: s.y,
          width: s.width,
          height: s.height,
        })),
        canvasWidth: design.canvas.width,
        canvasHeight: design.canvas.height,
        safeMargin: 28,
        contentMaxX,
        threshold: 6,
      });

      const clampedX = Math.max(0, Math.min(design.canvas.width - el.width, snap.x));
      const clampedY = Math.max(0, Math.min(design.canvas.height - el.height, snap.y));

      setActiveGuides(snap.guides);
      onUpdateElementPosition(el.id, clampedX, clampedY);
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      dragStartRef.current = null;
      setActiveGuides([]);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleResizeMouseDown = (e: React.MouseEvent, el: CanvasElement) => {
    e.stopPropagation();
    if (!onUpdateElementSize) return;
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startWidth = el.width;
    const startHeight = el.height;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = (moveEvent.clientX - startMouseX) / (zoomLevel || 1);
      const dy = (moveEvent.clientY - startMouseY) / (zoomLevel || 1);
      const newWidth = Math.max(30, Math.round((startWidth + dx) / 5) * 5);
      const newHeight = Math.max(16, Math.round((startHeight + dy) / 5) * 5);
      onUpdateElementSize(el.id, newWidth, newHeight);
    };

    const handleMouseUp = () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const isLightCanvas = (() => {
    const hex = (design.theme.background || "#FAF8F3").replace(/^#/, "");
    if (hex.length !== 6) return true;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
  })();

  return (
    <div
      style={{
        width: `${design.canvas.width}px`,
        height: `${design.canvas.height}px`,
        backgroundColor: design.theme.background,
        borderColor: isLightCanvas ? "#172033" : design.theme.borderColor,
      }}
      className="relative rounded-2xl border shadow-[0_14px_34px_-16px_rgba(23,32,51,0.2)] overflow-hidden select-none"
    >
      {/* Background Image Layer if present */}
      {design.backgroundImage?.url && (
        <div
          className="absolute inset-0 pointer-events-none z-0"
          style={{
            backgroundImage: `url(${design.backgroundImage.url})`,
            backgroundSize: design.backgroundImage.fit || "cover",
            backgroundPosition: design.backgroundImage.position || "center",
            backgroundRepeat: "no-repeat",
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: design.backgroundImage.overlayColor || "#000000",
              opacity: design.backgroundImage.overlayOpacity ?? 0.4,
            }}
          />
        </div>
      )}

      {/* Smart Snap Guides & Safe Print Margins (QR Safe Zone rendered cleanly inside stub with zero overlap) */}
      <SnapGuidesOverlay
        canvasWidth={design.canvas.width}
        canvasHeight={design.canvas.height}
        guides={activeGuides}
        showSafeZones={showSafeMargins}
        safeMargin={28}
        qrSafeZone={null}
      />

      {/* Render Canvas Elements with Dragging, Inline Edit & Resize */}
      {design.elements.map((el) => {
        const isSelected = el.id === selectedElementId;
        const isInlineEditing = inlineEditingId === el.id;
        const currentText = getElementCurrentText ? getElementCurrentText(el) : (el.sampleValue ?? el.text ?? "");
        const displayText = showSyntheticData
          ? (currentText || (el.bindingKey ? `{{${el.bindingKey}}}` : ""))
          : (el.bindingKey ? `{{${el.bindingKey}}}` : (el.text ?? ""));

        return (
          <div
            key={el.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectElement(el.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onSelectElement(el.id);
              onSetInlineEditingId?.(el.id);
            }}
            onMouseDown={(e) => {
              if (isInlineEditing) return;
              handleElementMouseDown(e, el);
            }}
            style={{
              position: "absolute",
              left: `${el.x}px`,
              top: `${el.y}px`,
              width: `${el.width}px`,
              height: `${el.height}px`,
              zIndex: el.zIndex,
              color: el.color || design.theme.textColor,
              fontSize: `${el.fontSize || 14}px`,
              fontWeight: el.fontWeight || "normal",
              textAlign: el.alignment || "left",
              letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
              lineHeight: el.lineHeight ? `${el.lineHeight}` : undefined,
              transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              transformOrigin: "center center",
            }}
            className={`transition-shadow flex items-center relative ${
              isInlineEditing ? "cursor-text ring-2 ring-[#1769E8]" : "cursor-move"
            } ${
              isSelected
                ? isLightCanvas
                  ? "ring-2 ring-[#1769E8] ring-offset-2 ring-offset-[#FAF8F3] rounded-md bg-[#1769E8]/10"
                  : "ring-2 ring-[#FFD600] ring-offset-2 ring-offset-neutral-900 rounded-md bg-[#FFD600]/10"
                : isLightCanvas
                ? "hover:ring-1 hover:ring-[#1769E8]/50 rounded-md"
                : "hover:ring-1 hover:ring-[#FFD600]/50 rounded-md"
            }`}
            title="Click to select, drag to reposition, double-click to inline edit text"
          >
            {isInlineEditing ? (
              <input
                autoFocus
                type="text"
                value={currentText}
                onChange={(e) => onUpdateElementText?.(el.id, e.target.value)}
                onBlur={() => onSetInlineEditingId?.(null)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter" || e.key === "Escape") {
                    onSetInlineEditingId?.(null);
                  }
                }}
                className={`w-full h-full rounded px-1.5 outline-none ring-2 ${
                  isLightCanvas
                    ? "bg-[#FFFDF7] text-[#172033] ring-[#1769E8]"
                    : "bg-black/80 text-white ring-[#FFD600]"
                }`}
                style={{
                  color: el.color || design.theme.textColor,
                  fontSize: `${el.fontSize || 14}px`,
                  fontWeight: el.fontWeight || "normal",
                  textAlign: el.alignment || "left",
                }}
              />
            ) : (
              <span className="truncate w-full select-none">
                {displayText || <span className="opacity-40 italic">[Empty]</span>}
              </span>
            )}

            {/* Resize Handle */}
            {isSelected && !isInlineEditing && onUpdateElementSize && (
              <div
                onMouseDown={(e) => handleResizeMouseDown(e, el)}
                className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-[#1769E8] border-2 border-[#FFFDF7] rounded-sm cursor-se-resize z-30 shadow"
                title="Drag to resize"
              />
            )}
          </div>
        );
      })}

      {/* Perforated Stub Element (Sunburst #FFD600 on light Memphis theme, zero overlapping text) */}
      {design.stub.perforationPosition === "right" && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 0,
            bottom: 0,
            width: `${design.stub.stubWidth || 240}px`,
            backgroundColor: isLightCanvas ? "#FFD600" : design.theme.surface,
            borderLeft: isLightCanvas
              ? "1.5px dashed rgba(23, 32, 51, 0.35)"
              : "1px dashed #3A4048",
          }}
          className="px-5 py-6 flex flex-col items-center justify-between text-center pointer-events-none"
        >
          {/* Top Header: SUBMIT PASS cleanly spaced above QR */}
          <div className="space-y-0.5">
            <span
              style={{ color: isLightCanvas ? "#172033" : design.theme.accent }}
              className="text-[11px] font-black uppercase tracking-[0.12em] block leading-tight"
            >
              {design.stub.badgeText || "SUBMIT PASS"}
            </span>
            <span
              className={`text-[9px] font-bold uppercase tracking-[0.1em] block ${
                isLightCanvas ? "text-[#172033]/75" : "text-white/50"
              }`}
            >
              Check-In Stub
            </span>
          </div>

          {/* Center QR Box with optional non-overlapping QR Safe Zone guide */}
          <div
            className={`relative flex flex-col items-center justify-center rounded-2xl p-2.5 transition-colors ${
              showSafeMargins
                ? isLightCanvas
                  ? "border-2 border-dashed border-[#172033]/45 bg-[#FFFDF7]/40"
                  : "border-2 border-dashed border-amber-400/60 bg-black/20"
                : ""
            }`}
          >
            {showSafeMargins && (
              <span
                className={`mb-1.5 inline-block rounded-full px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.12em] ${
                  isLightCanvas
                    ? "bg-[#172033] text-[#FFD600]"
                    : "bg-amber-400/20 text-amber-300"
                }`}
              >
                QR SAFE ZONE
              </span>
            )}
            <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center p-1.5 shadow-xs border border-[#172033]/10">
              <QrCode className="h-20 w-20 text-[#172033]" />
            </div>
          </div>

          {/* Bottom Footer: SECURE QR CODE cleanly below QR */}
          <span
            className={`text-[9.5px] font-mono font-bold uppercase tracking-[0.1em] ${
              isLightCanvas ? "text-[#172033]/85" : "text-[#858B93]"
            }`}
          >
            SECURE QR CODE
          </span>
        </div>
      )}
    </div>
  );
}


