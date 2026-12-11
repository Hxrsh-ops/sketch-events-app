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
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Shield,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { CustomSwitch } from "@/components/ui/custom-switch";
import { toast } from "@/components/ui/notification-toast";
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
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Enforce Memphis Light theme on Settings mount
  useEffect(() => {
    if (theme !== "light") {
      setTheme("light");
    }
  }, [theme, setTheme]);

  const passwordHasMinLength = newPassword.length >= 8;
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const hasPasswordMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleUpdateAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword.length < 8) {
      const msg = "Password must be at least 8 characters long.";
      setPasswordFeedback({ type: "error", text: msg });
      toast.error(msg, "Invalid Password");
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match. Please verify both fields.";
      setPasswordFeedback({ type: "error", text: msg });
      toast.error(msg, "Password Mismatch");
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
        const lowerMsg = (error.message || "").toLowerCase();
        const friendlyMsg =
          lowerMsg.includes("session") ||
          lowerMsg.includes("reauth") ||
          lowerMsg.includes("jwt") ||
          lowerMsg.includes("not authenticated")
            ? "Your authentication session requires recent verification. Please sign out and sign back in, then try updating your password again."
            : error.message;
        setPasswordFeedback({ type: "error", text: friendlyMsg });
        toast.error(friendlyMsg, "Password Update Failed");
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      const successMsg = `Password updated for ${user?.email || "your account"}. You can now sign in with your email and password on any browser or mobile device.`;
      setPasswordFeedback({
        type: "success",
        text: successMsg,
      });
      toast.success(successMsg, "Password Updated");
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error ? err.message : "Failed to update password.";
      setPasswordFeedback({
        type: "error",
        text: rawMessage,
      });
      toast.error(rawMessage, "Password Update Failed");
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
  const [systemStatus, setSystemStatus] = useState<{
    mode?: string;
    email?: {
      activeProvider: string;
      activeProviderConfigured: boolean;
      resendConfigured: boolean;
      brevoConfigured: boolean;
      mailpitConfigured: boolean;
    };
    migrations?: {
      count: number;
      range: string | null;
    };
  } | null>(null);

  useEffect(() => {
    try {
      const env = getAppEnv();
      setIsProduction(env.mode === "production");
    } catch {
      setIsProduction(false);
    }

    let cancelled = false;
    if (user?.role === "master_admin" && typeof fetch === "function") {
      fetch("/api/settings/status", { credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setSystemStatus(data);
          }
        })
        .catch(() => {
          // Keep neutral fallback status when offline/test
        });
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

    return () => {
      cancelled = true;
    };
  }, [user?.role]);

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
    locked?: boolean;
    lockBadge?: string;
  }[] = [
    {
      value: "light",
      label: "Light Theme (Memphis)",
      desc: "Active enforced theme — warm ivory canvas with crisp ink typography",
      icon: Sun,
      iconBoxClass: "bg-[#FEF08A] text-[#172033]",
      locked: false,
    },
    {
      value: "dark",
      label: "Dark Theme",
      desc: "Disabled while Memphis Light is enforced across the platform",
      icon: Moon,
      iconBoxClass: "bg-[#E8E1D1] text-[#5C6475]",
      locked: true,
      lockBadge: "Unavailable",
    },
    {
      value: "system",
      label: "System Preference",
      desc: "OS theme auto-switching is disabled to preserve Memphis contrast",
      icon: Laptop,
      iconBoxClass: "bg-[#E8E1D1] text-[#5C6475]",
      locked: true,
      lockBadge: "Locked to Memphis Light",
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
      <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <Palette className="h-5 w-5 text-[#172033] mt-0.5 shrink-0 stroke-[2]" />
            <div>
              <h2 className="text-[16px] font-black tracking-tight text-[#172033]">
                Appearance &amp; Theme System
              </h2>
              <p className="text-xs font-medium text-[#5C6475] mt-0.5">
                Memphis Light is locked as the active workspace theme for consistent contrast.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD600] bg-[#FFFBE6] px-3 py-1 text-[10.5px] font-extrabold text-[#172033]">
            <Lock className="h-3 w-3 stroke-[2.2]" />
            <span>Locked to Memphis Light</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4">
          {THEME_CARDS.map((opt) => {
            const Icon = opt.icon;
            const isLocked = Boolean(opt.locked);
            const isSelected = !isLocked && (theme === "light" || opt.value === "light");
            return (
              <button
                key={opt.value}
                type="button"
                disabled={isLocked}
                aria-disabled={isLocked}
                onClick={() => {
                  if (!isLocked) setTheme("light");
                }}
                className={`relative flex items-start sm:items-center gap-3.5 text-left p-4 rounded-2xl transition-colors select-none outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30 ${
                  isSelected
                    ? "bg-[#FFFBE6] border-[1.5px] border-[#FFD600]"
                    : isLocked
                    ? "bg-[#F7F3E9] border border-[#DDD6C5] cursor-not-allowed opacity-60"
                    : "bg-[#FFFDF7] border border-[#DDD6C5] hover:border-[#C9C0AC] hover:bg-[#FAF4E6]/50"
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${opt.iconBoxClass}`}
                >
                  <Icon className="h-5 w-5 stroke-[2]" />
                </div>
                <div className="min-w-0 flex-1 pr-6">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="block text-[13.5px] font-extrabold text-[#172033] leading-tight">
                      {opt.label}
                    </span>
                    {isLocked && opt.lockBadge && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] px-2 py-0.5 text-[9.5px] font-bold text-[#5C6475]">
                        <Lock className="h-2.5 w-2.5" />
                        <span>{opt.lockBadge}</span>
                      </span>
                    )}
                  </div>
                  <span className="mt-1 block text-[11.5px] font-medium text-[#5C6475] leading-snug">
                    {opt.desc}
                  </span>
                </div>
                {isSelected && (
                  <span className="absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#172033] text-[#FFFDF7]">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}
                {isLocked && (
                  <span
                    className="absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#E8E1D1] text-[#5C6475]"
                    aria-hidden="true"
                  >
                    <Lock className="h-3 w-3 stroke-[2.5]" />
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
        className="relative overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none space-y-5"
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
                {systemStatus?.migrations?.range
                  ? `Migrations Present (${systemStatus.migrations.range}, ${systemStatus.migrations.count} files)`
                  : isProduction
                    ? "Verified via Supabase Migrations"
                    : "Validated (Preview Schema)"}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {(() => {
              const activeProvider = systemStatus?.email?.activeProvider || "unset";
              const providers = [
                {
                  id: "resend",
                  label: "Resend",
                  configured: Boolean(systemStatus?.email?.resendConfigured),
                  fallbackNote: "Supported (Primary Option)",
                },
                {
                  id: "brevo",
                  label: "Brevo",
                  configured: Boolean(systemStatus?.email?.brevoConfigured),
                  fallbackNote: "Supported (Optional)",
                },
                {
                  id: "mailpit",
                  label: "Mailpit",
                  configured: Boolean(systemStatus?.email?.mailpitConfigured),
                  fallbackNote: "Local Dev SMTP",
                },
              ];

              return providers.map((prov) => {
                const isActive =
                  activeProvider === prov.id ||
                  (prov.id === "mailpit" && activeProvider === "local");
                const statusText = !isProduction
                  ? isActive
                    ? "Active (Preview Mode)"
                    : prov.fallbackNote
                  : !systemStatus
                    ? "Status Pending Check"
                    : isActive
                      ? prov.configured
                        ? "Active · Credentials Present"
                        : "Active · Missing API Key"
                      : prov.configured
                        ? "Standby · Key Configured"
                        : prov.fallbackNote;

                return (
                  <div
                    key={prov.id}
                    className={`p-3 rounded-xl border text-center ${
                      isActive && (!isProduction || prov.configured)
                        ? "border-[#BBF7D0] bg-[#DCFCE7]/50"
                        : isActive && isProduction && systemStatus && !prov.configured
                          ? "border-[#FECACA] bg-[#FEF2F2]/70"
                          : "border-[#DDD6C5] bg-[#FFF9EF]"
                    }`}
                  >
                    <div className="font-extrabold text-xs text-[#172033]">{prov.label}</div>
                    <span
                      className={`text-[9.5px] font-bold block mt-1 ${
                        isActive && isProduction && systemStatus && !prov.configured
                          ? "text-[#B91C1C]"
                          : isActive
                            ? "text-[#166534]"
                            : "text-[#5C6475]"
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                );
              });
            })()}
          </div>
          <div className="border-t border-[#E8E1D1] pt-3 text-[11px] text-[#5C6475] space-y-1">
            <p>
              • <strong className="text-[#172033]">Configured Provider:</strong>{" "}
              {systemStatus?.email
                ? `${systemStatus.email.activeProvider.toUpperCase()} (${
                    !isProduction
                      ? "simulated in preview runtime"
                      : systemStatus.email.activeProviderConfigured
                        ? "server credentials configured; domain verification managed in provider dashboard"
                        : "missing provider API key or URL"
                  })`
                : isProduction
                  ? "Checking server environment configuration..."
                  : "Preview Runtime (no live email dispatch)"}
            </p>
            <p>
              • <strong className="text-[#172033]">Supported Adapters:</strong>{" "}
              Resend REST API, Brevo REST API, and local Mailpit SMTP capture.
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
        <div className="rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-4 sm:p-6 shadow-none space-y-5 md:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8E1D1]">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF08A] text-[#172033]">
                <Key className="h-5 w-5 stroke-[2]" />
              </div>
              <div>
                <h2 className="text-[15px] font-black text-[#172033]">
                  Administrator Account Password
                </h2>
                <p className="text-xs font-medium text-[#5C6475]">
                  Set or update an email login password for your signed-in account
                  (useful for mobile browsers where Google OAuth is unavailable).
                </p>
              </div>
            </div>
          </div>

          {/* Explicit Personal-Account Scope Pill */}
          <div className="flex items-start sm:items-center gap-2.5 rounded-xl border border-[#E5D7A0] bg-[#FFFBE6] px-3.5 py-2.5 text-xs text-[#172033]">
            <Shield className="h-4 w-4 shrink-0 text-[#1769E8] mt-0.5 sm:mt-0" />
            <span className="font-semibold leading-snug">
              Applies only to your account (
              <span className="font-mono font-extrabold">
                {user?.email || "your signed-in email"}
              </span>
              ) — other admin accounts are not affected.
            </span>
          </div>

          {passwordFeedback && (
            <div
              role={passwordFeedback.type === "error" ? "alert" : "status"}
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold ${
                passwordFeedback.type === "success"
                  ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
                  : "border-[#FECDD3] bg-[#FEE2E2] text-[#B91C1C]"
              }`}
            >
              {passwordFeedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{passwordFeedback.text}</span>
            </div>
          )}

          <form
            onSubmit={handleUpdateAccountPassword}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-new-password"
                  className="text-xs font-extrabold text-[#172033]"
                >
                  New Password
                </label>
                <div className="relative">
                  <Input
                    id="settings-new-password"
                    type={showNewPassword ? "text" : "password"}
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="rounded-xl border-[#DDD6C5] bg-[#FFFDF7] pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#5C6475] hover:text-[#172033] hover:bg-[#F3ECD2]/60 transition-colors"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-confirm-password"
                  className="text-xs font-extrabold text-[#172033]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Input
                    id="settings-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="rounded-xl border-[#DDD6C5] bg-[#FFFDF7] pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#5C6475] hover:text-[#172033] hover:bg-[#F3ECD2]/60 transition-colors"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <Button
                  type="submit"
                  variant="default"
                  loading={passwordLoading}
                  disabled={!passwordHasMinLength || !passwordsMatch}
                  className="w-full sm:w-auto gap-2 rounded-xl h-10 px-5 bg-[#172033] text-[#FFFDF7] hover:bg-[#24304A] text-xs font-bold shadow-none disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Password</span>
                </Button>
              </div>
            </div>

            {/* Live validation indicators */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 border ${
                  passwordHasMinLength
                    ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
                    : "border-[#DDD6C5] bg-[#FFF9EF] text-[#5C6475]"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>At least 8 characters</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 border ${
                  passwordsMatch
                    ? "border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]"
                    : hasPasswordMismatch
                    ? "border-[#FECDD3] bg-[#FEE2E2] text-[#B91C1C]"
                    : "border-[#DDD6C5] bg-[#FFF9EF] text-[#5C6475]"
                }`}
              >
                {hasPasswordMismatch ? (
                  <AlertCircle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {hasPasswordMismatch ? "Passwords do not match" : "Passwords match"}
                </span>
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
