"use client";

import { useState, useEffect } from "react";
import {
  Mail,
  ShieldCheck,
  Building2,
  Key,
  Database,
  CheckCircle2,
  Sliders,
  Save,
  Palette,
  Sun,
  Moon,
  Laptop,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { CustomSwitch } from "@/components/ui/custom-switch";
import {
  MemphisHeroBanner,
  MemphisCornerAccent,
} from "@/components/theme/memphis-ui";
import { useTheme, Theme } from "@/components/theme/theme-provider";
import { getAppEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth/auth-context";
import { AccessDenied } from "@/components/auth/access-denied";

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [audioFeedback, setAudioFeedback] = useState(true);
  const [autoAdvanceScan, setAutoAdvanceScan] = useState(true);
  const [gracePeriod, setGracePeriod] = useState("30");
  const [defaultCapacity, setDefaultCapacity] = useState("200");
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleUpdateAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword.length < 8) {
      setPasswordFeedback({
        type: "error",
        text: "Password must be at least 8 characters long.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        text: "Passwords do not match.",
      });
      return;
    }

    setPasswordLoading(true);
    try {
      const supabase = createClient();
      if (!supabase) {
        throw new Error("Authentication client is unavailable.");
      }
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setPasswordFeedback({ type: "error", text: error.message });
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback({
        type: "success",
        text: "Account password updated. You can now sign in with your email and password on any browser or mobile device.",
      });
    } catch (err: any) {
      setPasswordFeedback({
        type: "error",
        text: err?.message || "Failed to update password.",
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  const initialIsProd = (() => {
    try {
      return getAppEnv().mode === "production";
    } catch {
      return false;
    }
  })();
  const [isProduction, setIsProduction] = useState(initialIsProd);

  useEffect(() => {
    try {
      const env = getAppEnv();
      setIsProduction(env.mode === "production");
    } catch {
      setIsProduction(false);
    }

    if (typeof window !== "undefined") {
      const storedAudio = localStorage.getItem("sketch_attendance_audio");
      if (storedAudio !== null) setAudioFeedback(storedAudio === "true");

      const storedAuto = localStorage.getItem("sketch_attendance_auto_advance");
      if (storedAuto !== null) setAutoAdvanceScan(storedAuto === "true");

      const storedGrace = localStorage.getItem(
        "sketch_attendance_grace_period"
      );
      if (storedGrace) setGracePeriod(storedGrace);

      const storedCap = localStorage.getItem("sketch_default_capacity");
      if (storedCap) setDefaultCapacity(storedCap);
    }
  }, []);

  if (user && user.role !== "master_admin") {
    return (
      <AccessDenied
        currentRole={user.role}
        requiredRoles={["master_admin"]}
        moduleName="System Settings & Infrastructure"
      />
    );
  }

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    if (typeof window !== "undefined") {
      localStorage.setItem("sketch_attendance_audio", String(audioFeedback));
      localStorage.setItem(
        "sketch_attendance_auto_advance",
        String(autoAdvanceScan)
      );
      localStorage.setItem("sketch_attendance_grace_period", gracePeriod);
      localStorage.setItem("sketch_default_capacity", defaultCapacity);
      window.dispatchEvent(new Event("sketch_settings_updated"));
    }
    setSavedFeedback(
      "Terminal and operational preferences saved successfully."
    );
    setTimeout(() => setSavedFeedback(null), 4000);
  };

  const THEME_CARDS: {
    value: Theme;
    label: string;
    desc: string;
    icon: typeof Sun;
    iconBoxClass: string;
  }[] = [
    {
      value: "light",
      label: "Light Theme",
      desc: "Clean high-contrast ivory canvas with bold typography",
      icon: Sun,
      iconBoxClass: "bg-[#FEF08A] text-[#172033]",
    },
    {
      value: "dark",
      label: "Dark Theme",
      desc: "Restrained graphite surfaces designed for low-light operations",
      icon: Moon,
      iconBoxClass: "bg-[#DBEAFE] text-[#1E40AF]",
    },
    {
      value: "system",
      label: "System Preference",
      desc: "Automatically follows your device's operating system theme",
      icon: Laptop,
      iconBoxClass: "bg-[#EDE9FE] text-[#4C1D95]",
    },
  ];

  return (
    <div className="flex flex-col space-y-6 pb-12 max-w-[1440px] mx-auto text-[#172033]">
      {/* Full-Bleed Sunburst Memphis Hero Banner */}
      <MemphisHeroBanner
        kicker="SKETCHHUB WORKSPACE / SETTINGS"
        title="System Settings & Preferences"
        showAccentDash={false}
        description="Appearance theme, platform infrastructure state, terminal operational controls, and cryptographic parameters."
        badge={
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider ${
              isProduction
                ? "bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]"
                : "bg-[#FFFDF7] text-[#172033] border border-[#172033]/20"
            }`}
          >
            {isProduction ? "PRODUCTION LIVE" : "PREVIEW MODE"}
          </span>
        }
      />

      {savedFeedback && (
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#172033] text-[#FFFDF7] px-5 py-3.5 text-xs flex items-center justify-between shadow-none">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FFD600]" />
            <span className="font-semibold">{savedFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedFeedback(null)}
            className="text-[11px] text-[#FFFDF7]/75 hover:text-[#FFFDF7] underline ml-3 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Appearance & Theme System Card */}
      <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
        <div className="flex items-start gap-2.5">
          <Palette className="h-5 w-5 text-[#172033] mt-0.5 shrink-0 stroke-[2]" />
          <div>
            <h2 className="text-[16px] font-black tracking-tight text-[#172033]">
              Appearance &amp; Theme System
            </h2>
            <p className="text-xs font-medium text-[#5C6475] mt-0.5">
              Choose the approved visual theme for the platform.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {THEME_CARDS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTheme(opt.value)}
                className={`relative flex items-center gap-3.5 text-left p-4 rounded-2xl transition-colors select-none outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30 ${
                  isSelected
                    ? "bg-[#FFFBE6] border-[1.5px] border-[#FFD600]"
                    : "bg-[#FFFDF7] border border-[#DDD6C5] hover:border-[#C9C0AC] hover:bg-[#FAF4E6]/50"
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${opt.iconBoxClass}`}
                >
                  <Icon className="h-5 w-5 stroke-[2]" />
                </div>
                <div className="min-w-0 flex-1 pr-6">
                  <span className="block text-[13.5px] font-extrabold text-[#172033] leading-tight">
                    {opt.label}
                  </span>
                  <span className="mt-1 block text-[11.5px] font-medium text-[#5C6475] leading-snug">
                    {opt.desc}
                  </span>
                </div>
                {isSelected && (
                  <span className="absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#172033] text-[#FFFDF7]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Attendance Desk & Operational Preferences Card */}
      <form
        onSubmit={handleSavePreferences}
        className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-5"
      >
        <MemphisCornerAccent variant="cobalt" />
        <div className="relative z-10 flex items-center gap-2.5">
          <Sliders className="h-5 w-5 text-[#172033] stroke-[2]" />
          <h2 className="text-[16px] font-black tracking-tight text-[#172033]">
            Attendance Desk &amp; Operational Preferences
          </h2>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-[#E8E1D1] gap-6 md:gap-0">
          {/* Left Column: Cobalt CustomSwitch Toggles */}
          <div className="space-y-5 md:pr-8 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-[13px] font-extrabold text-[#172033] block">
                  Audio Feedback on Scan
                </span>
                <span className="text-xs font-medium text-[#5C6475]">
                  Play a confirmation sound upon successful QR pass verification
                </span>
              </div>
              <CustomSwitch
                checked={audioFeedback}
                onChange={setAudioFeedback}
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="text-[13px] font-extrabold text-[#172033] block">
                  Continuous Camera Scanning
                </span>
                <span className="text-xs font-medium text-[#5C6475]">
                  Keep camera active after successful pass validation
                </span>
              </div>
              <CustomSwitch
                checked={autoAdvanceScan}
                onChange={setAutoAdvanceScan}
              />
            </div>
          </div>

          {/* Right Column: Numeric Inputs + Sunburst Save Button */}
          <div className="space-y-4 md:pl-8">
            <div>
              <label className="text-xs font-extrabold text-[#172033] block mb-1.5">
                Check-in Grace Period (Minutes before start)
              </label>
              <Input
                type="number"
                value={gracePeriod}
                onChange={(e) => setGracePeriod(e.target.value)}
                className="h-10 text-xs font-semibold max-w-xs rounded-xl border-[#DDD6C5] bg-[#FFFDF7]"
              />
            </div>

            <div>
              <label className="text-xs font-extrabold text-[#172033] block mb-1.5">
                Default Event Capacity Fallback
              </label>
              <Input
                type="number"
                value={defaultCapacity}
                onChange={(e) => setDefaultCapacity(e.target.value)}
                className="h-10 text-xs font-semibold max-w-xs rounded-xl border-[#DDD6C5] bg-[#FFFDF7]"
              />
            </div>

            <div className="pt-1 flex justify-end">
              <Button
                type="submit"
                variant="default"
                size="sm"
                className="rounded-xl h-10 text-xs font-extrabold gap-2 px-5 bg-[#FFD600] text-[#172033] hover:bg-[#F2CB00] border border-[#E5C200] shadow-none"
              >
                <Save className="h-4 w-4 text-[#172033]" />
                <span>Save Preferences</span>
              </Button>
            </div>
          </div>
        </div>
      </form>

      {/* Bottom 2-Column Infrastructure Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left: Organization Identity with Top-Right Yellow Triangle Corner */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            fill="none"
            className="pointer-events-none absolute top-0 right-0 h-11 w-11 select-none"
          >
            <path d="M 14 0 L 56 0 L 56 42 Z" fill="#FFD600" />
          </svg>

          <div className="relative z-10 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#172033]">
              <Building2 className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-[15px] font-black text-[#172033]">
                Organization Identity
              </h3>
              <p className="text-xs font-medium text-[#5C6475]">
                Tenant metadata and branding configuration.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs border-t border-[#E8E1D1] pt-3.5">
            <div className="flex justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">
                Organization Name:
              </span>
              <span className="font-extrabold text-[#172033] text-right">
                SketchHUB Event Operations Platform
              </span>
            </div>
            <div className="flex justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">
                Domain / Slug:
              </span>
              <span className="font-mono font-extrabold text-[#172033]">
                sketch.org
              </span>
            </div>
            <div className="flex justify-between gap-3 py-1">
              <span className="text-[#5C6475] font-medium">
                Active Administrator:
              </span>
              <span className="font-extrabold text-[#172033] text-right">
                {user?.name || "Administrator"} (
                {user?.role?.replace("_", " ") || "coordinator"})
              </span>
            </div>
          </div>
        </div>

        {/* Right: Database Ledger & Security (PostgreSQL) with Top-Right Coral Triangle Corner */}
        <div className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            fill="none"
            className="pointer-events-none absolute top-0 right-0 h-11 w-11 select-none"
          >
            <path d="M 14 0 L 56 0 L 56 42 Z" fill="#F04438" />
          </svg>

          <div className="relative z-10 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#172033]">
              <Database className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-[15px] font-black text-[#172033]">
                Database Ledger &amp; Security (PostgreSQL)
              </h3>
              <p className="text-xs font-medium text-[#5C6475]">
                PostgreSQL with strict Row-Level Security.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs border-t border-[#E8E1D1] pt-3.5">
            <div className="flex items-center justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">Runtime Mode:</span>
              <span
                className={`rounded-full px-3 py-0.5 font-extrabold text-[10.5px] ${
                  isProduction
                    ? "bg-[#DCFCE7] text-[#166534] border border-[#BBF7D0]"
                    : "bg-[#EFECE4] text-[#172033]"
                }`}
              >
                {isProduction
                  ? "PostgreSQL Production (Live Supabase Client)"
                  : "Client Preview Runtime (Isolated Mock State)"}
              </span>
            </div>
            <div className="flex justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">Domain Schema:</span>
              <span className="font-extrabold text-[#172033] text-right">
                {isProduction
                  ? "Migrations Synchronized (00001–00011)"
                  : "Validated (CONTEXT/05-domain-model.md)"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-1">
              <span className="text-[#5C6475] font-medium">
                Connection Status:
              </span>
              {isProduction ? (
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[#166534]">
                  <span
                    className="h-2.5 w-2.5 rounded-full bg-[#22A06B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Active persistent database connection</span>
                </span>
              ) : (
                <span className="text-[#5C6475] italic font-medium">
                  Zero external credentials needed for preview
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Email Provider Adapter */}
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF08A] text-[#172033]">
              <Mail className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-[15px] font-black text-[#172033]">
                Email Provider Adapter
              </h3>
              <p className="text-xs font-medium text-[#5C6475]">
                Provider-neutral outbox abstraction with automated retry
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="p-3 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7]/50 text-center">
              <div className="font-extrabold text-xs text-[#172033]">Brevo</div>
              <span className="text-[9.5px] font-bold text-[#166534] block mt-1">
                {isProduction ? "Configured & Live Verified" : "Preview Adapter"}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] text-center">
              <div className="font-bold text-xs text-[#172033]">Resend</div>
              <span className="text-[9.5px] font-medium text-[#5C6475] block mt-1">
                Supported (Optional)
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] text-center">
              <div className="font-bold text-xs text-[#172033]">Mailpit</div>
              <span className="text-[9.5px] font-medium text-[#5C6475] block mt-1">
                Implemented (Local Dev)
              </span>
            </div>
          </div>
          <div className="border-t border-[#E8E1D1] pt-3 text-[11px] text-[#5C6475] space-y-1">
            <p>
              • <strong className="text-[#172033]">Brevo:</strong> Active
              primary transactional email adapter; verified live delivery via
              Brevo REST API.
            </p>
            <p>
              • <strong className="text-[#172033]">Resend:</strong> Multi-tier
              adapter available when a custom verified domain is configured.
            </p>
            <p>
              • <strong className="text-[#172033]">Mailpit:</strong>{" "}
              Zero-dependency SMTP adapter ready for isolated offline
              development.
            </p>
          </div>
        </div>

        {/* QR Credential Signatures */}
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE9FE] text-[#4C1D95]">
              <Key className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-[15px] font-black text-[#172033]">
                QR Credential Signatures
              </h3>
              <p className="text-xs font-medium text-[#5C6475]">
                HMAC-SHA256 pass hashing &amp; tamper-proof validation
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs border-t border-[#E8E1D1] pt-3.5">
            <div className="flex justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">Algorithm:</span>
              <span className="font-mono font-extrabold text-[#172033]">
                HMAC-SHA256
              </span>
            </div>
            <div className="flex justify-between gap-3 py-1 border-b border-[#E8E1D1]/70">
              <span className="text-[#5C6475] font-medium">
                Replay Prevention:
              </span>
              <span className="text-[#172033] font-extrabold">
                One-Time Desk Scan Lock
              </span>
            </div>
            <div className="flex justify-between gap-3 py-1">
              <span className="text-[#5C6475] font-medium">
                Security Standard:
              </span>
              <span className="text-[#5C6475] font-medium text-right">
                {isProduction
                  ? "Database-backed unique credentials & signature verification"
                  : "Simulated in-memory hashing for preview"}
              </span>
            </div>
          </div>
        </div>

        {/* Administrative Access & RBAC */}
        <div className="md:col-span-2 rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEE2E2] text-[#B91C1C]">
              <ShieldCheck className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h3 className="text-[15px] font-black text-[#172033]">
                Administrative Access &amp; Role-Based Access Control (RBAC)
              </h3>
              <p className="text-xs font-medium text-[#5C6475]">
                Strict 4-tier authorization matrix enforced at both server-side
                action and page route levels
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="p-4 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-xs text-[#172033]">
                  Master Admin
                </span>
                <Badge className="bg-[#172033] text-[#FFFDF7] text-[9px] font-bold">
                  Root Tier
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-[#5C6475] leading-relaxed">
                Full platform access: event creation/deletion, ticket studio,
                system settings, database management, and audit logs.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-xs text-[#172033]">
                  Event Manager
                </span>
                <Badge
                  variant="outline"
                  className="text-[#172033] border-[#DDD6C5] bg-[#FFFDF7] text-[9px] font-bold"
                >
                  Operator Tier
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-[#5C6475] leading-relaxed">
                Event creation and editing, multi-stage rounds, ticket
                templates, attendee passes, communications, and certificates.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-xs text-[#172033]">
                  Attendance Staff
                </span>
                <Badge
                  variant="outline"
                  className="text-[#172033] border-[#DDD6C5] bg-[#FFFDF7] text-[9px] font-bold"
                >
                  Gate Tier
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-[#5C6475] leading-relaxed">
                Attendance desk camera scanner, rotating QR pass verification,
                manual participant search, and check-in overrides.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-xs text-[#172033]">
                  Analyst
                </span>
                <Badge
                  variant="outline"
                  className="text-[#172033] border-[#DDD6C5] bg-[#FFFDF7] text-[9px] font-bold"
                >
                  Read-Only
                </Badge>
              </div>
              <p className="text-[11px] font-medium text-[#5C6475] leading-relaxed">
                Read-only reporting, participant directory inspection,
                registration analytics, and structured CSV/JSON data exports.
              </p>
            </div>
          </div>
        </div>

        {/* Account Password Management */}
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 shadow-none space-y-5 md:col-span-2">
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#E8E1D1]">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF08A] text-[#172033]">
              <Key className="h-5 w-5 stroke-[2]" />
            </div>
            <div>
              <h2 className="text-[15px] font-black text-[#172033]">
                Administrator Account Password
              </h2>
              <p className="text-xs font-medium text-[#5C6475]">
                Set or update an email login password for{" "}
                {user?.email || "your account"} (useful for mobile browsers
                where Google OAuth is unavailable).
              </p>
            </div>
          </div>

          {passwordFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                passwordFeedback.type === "success"
                  ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
                  : "border-[#FECDD3] bg-[#FEE2E2] text-[#B91C1C]"
              }`}
            >
              {passwordFeedback.text}
            </div>
          )}

          <form
            onSubmit={handleUpdateAccountPassword}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="settings-new-password"
                className="text-xs font-extrabold text-[#172033]"
              >
                New Password
              </label>
              <Input
                id="settings-new-password"
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="rounded-xl border-[#DDD6C5] bg-[#FFFDF7]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-confirm-password"
                className="text-xs font-extrabold text-[#172033]"
              >
                Confirm Password
              </label>
              <Input
                id="settings-confirm-password"
                type="password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="rounded-xl border-[#DDD6C5] bg-[#FFFDF7]"
              />
            </div>

            <div>
              <Button
                type="submit"
                variant="default"
                loading={passwordLoading}
                className="w-full sm:w-auto gap-2 rounded-xl h-10 px-5 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold shadow-none"
              >
                <Save className="h-4 w-4" />
                <span>Save Password</span>
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
