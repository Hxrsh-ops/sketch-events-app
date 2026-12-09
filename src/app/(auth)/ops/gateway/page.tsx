"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  Check,
  X,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { BrandedInitScreen } from "@/components/feedback/branded-init-screen";
import { sanitizeInternalRedirect } from "@/lib/auth/redirect";
import {
  getAuthErrorMessage,
  isPlaceholderSupabaseUrl,
} from "@/lib/auth/auth-errors";
import {
  MemphisBrandStarburst,
  MemphisCornerAccent,
} from "@/components/theme/memphis-ui";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

function OpsGatewayForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect");
  const redirectTarget = sanitizeInternalRedirect(rawRedirect, "/");
  const urlError = searchParams.get("error");
  const urlDetails = searchParams.get("details") || searchParams.get("error_description");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [checkingExistingSession, setCheckingExistingSession] = useState(false);

  const isSupabasePlaceholder = isPlaceholderSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL
  );
  const isLocalPreviewMode =
    process.env.NODE_ENV !== "production" &&
    (process.env.NEXT_PUBLIC_APP_MODE?.trim().toLowerCase() === "preview" ||
      isSupabasePlaceholder);

  // Password Recovery Dialog State
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Set New Password (after clicking recovery email link) State
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordResetLoading, setPasswordResetLoading] = useState(false);
  const [passwordResetMessage, setPasswordResetMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Help & Navigation Toast State
  const [navNotice, setNavNotice] = useState<string | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    getAuthErrorMessage(urlError, urlDetails)
  );

  useEffect(() => {
    if (urlError) {
      setErrorMessage(getAuthErrorMessage(urlError, urlDetails));
    }
  }, [urlError, urlDetails]);

  // Genuine session check + password recovery link handling on initial mount
  useEffect(() => {
    let mounted = true;
    const supabase =
      isLocalPreviewMode || isSupabasePlaceholder ? null : createClient();

    const { data: authListener } = supabase
      ? supabase.auth.onAuthStateChange((event) => {
          if (!mounted) return;
          if (event === "PASSWORD_RECOVERY") {
            setPasswordResetMessage(null);
            setPasswordResetOpen(true);
            setCheckingExistingSession(false);
          }
        })
      : { data: { subscription: null } };

    async function checkExistingAuth() {
      const hashParams = new URLSearchParams(
        typeof window !== "undefined" ? window.location.hash.replace(/^#/, "") : ""
      );
      const hashError = hashParams.get("error_description") || hashParams.get("error");
      if (hashError && mounted) {
        setErrorMessage(
          hashError.replace(/\+/g, " ") +
            " Please request a fresh password reset link if needed."
        );
        setCheckingExistingSession(false);
        return;
      }

      const modeParam = searchParams.get("mode");
      const typeParam = searchParams.get("type") || hashParams.get("type");
      const codeParam = searchParams.get("code");
      const tokenHashParam = searchParams.get("token_hash");
      const isRecoveryFlow =
        modeParam === "reset" ||
        typeParam === "recovery" ||
        Boolean(codeParam) ||
        (typeof window !== "undefined" && window.location.hash.includes("type=recovery"));

      if (isRecoveryFlow && supabase) {
        try {
          if (codeParam) {
            await supabase.auth.exchangeCodeForSession(codeParam);
          } else if (tokenHashParam) {
            await supabase.auth.verifyOtp({ token_hash: tokenHashParam, type: "recovery" });
          }
          const { data: sessionData } = await supabase.auth.getUser();
          if (mounted) {
            if (sessionData?.user) {
              setPasswordResetMessage(null);
              setPasswordResetOpen(true);
            } else {
              setErrorMessage(
                "Password reset link is invalid or expired. Please request a new reset link."
              );
            }
            setCheckingExistingSession(false);
          }
          return;
        } catch (err: any) {
          if (mounted) {
            setErrorMessage(
              err?.message ||
                "Unable to verify password reset link. Please request a new one."
            );
            setCheckingExistingSession(false);
          }
          return;
        }
      }

      if (urlError) {
        if (mounted) setCheckingExistingSession(false);
        return;
      }

      try {
        if (supabase) {
          const { data, error } = await supabase.auth.getUser();
          if (error || !data?.user) {
            if (mounted) setCheckingExistingSession(false);
            return;
          }
          const user = data.user;
          if (user && mounted) {
            const { data: profile, error: profileErr } = await (supabase as any)
              .from("admin_profiles")
              .select("id, role")
              .eq("id", user.id)
              .maybeSingle();

            if (profile?.role && mounted) {
              router.replace(redirectTarget);
              return;
            } else if (!profileErr && mounted) {
              await supabase.auth.signOut();
            }
          }
        }
      } catch {
        // Proceed to show login
      } finally {
        if (mounted) setCheckingExistingSession(false);
      }
    }

    checkExistingAuth();
    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [isLocalPreviewMode, isSupabasePlaceholder, redirectTarget, router, searchParams, urlError]);

  useEffect(() => {
    if (!recoveryOpen && !passwordResetOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (recoveryOpen) setRecoveryOpen(false);
        if (passwordResetOpen) setPasswordResetOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [recoveryOpen, passwordResetOpen]);

  const handlePreviewLogin = async () => {
    setErrorMessage(null);
    setPreviewLoading(true);
    try {
      const response = await fetch("/api/auth/preview-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        setErrorMessage(
          data?.message ||
            "Unable to start Local Preview Mode. Verify APP_MODE=preview in .env.local."
        );
        setPreviewLoading(false);
        return;
      }
      router.replace(redirectTarget);
      router.refresh();
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Unable to connect to local preview authentication endpoint."
      );
      setPreviewLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setEmailError(null);
    setPasswordError(null);

    if (isLocalPreviewMode || isSupabasePlaceholder) {
      setErrorMessage(
        isLocalPreviewMode
          ? "Local Preview Mode is active (Supabase is not configured). Click 'Enter Local Preview Mode' above to access the dashboard, or configure real Supabase credentials in .env.local."
          : "Supabase is not configured (placeholder URL detected). Configure real NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY values to sign in with email and password."
      );
      return;
    }

    const trimmedIdentifier = email.trim();
    let hasValidationError = false;

    if (!trimmedIdentifier) {
      setEmailError("Please enter your administrator email address.");
      hasValidationError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedIdentifier)) {
      setEmailError("Please enter a valid administrator email address.");
      hasValidationError = true;
    }

    if (!password) {
      setPasswordError("Please enter your password.");
      hasValidationError = true;
    }

    if (hasValidationError) {
      return;
    }

    setEmailLoading(true);

    try {
      const supabase = createClient();
      if (!supabase) {
        throw new Error("Authentication client is unavailable. Check environment variables.");
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedIdentifier,
        password,
      });

      if (error) {
        if (
          error.message?.toLowerCase().includes("invalid login credentials") ||
          error.message?.toLowerCase().includes("invalid grant")
        ) {
          setErrorMessage(
            "Invalid email or password. If your administrator account was registered using Google OAuth, please use 'Continue with Google' or use 'Forgot Password' below to establish an email password."
          );
        } else {
          setErrorMessage(error.message);
        }
        setEmailLoading(false);
        return;
      }

      if (data.user) {
        const { data: profile, error: profileErr } = await (supabase as any)
          .from("admin_profiles")
          .select("id, role")
          .eq("id", data.user.id)
          .single();

        if (profileErr || !profile) {
          if (profileErr && profileErr.code !== "PGRST116") {
            setErrorMessage(
              `Backend Connection Failure: Unable to verify administrator status (${profileErr.message}). Supabase may be paused or unreachable.`
            );
            setEmailLoading(false);
            return;
          }
          await supabase.auth.signOut();
          setErrorMessage(
            "Access Denied: This account is not registered in the SketchHUB administrator roster."
          );
          setEmailLoading(false);
          return;
        }

        router.replace(redirectTarget);
        router.refresh();
      }
    } catch (err: any) {
      setErrorMessage(err.message || "An unexpected error occurred during authentication.");
      setEmailLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    if (isLocalPreviewMode || isSupabasePlaceholder) {
      setErrorMessage(
        isLocalPreviewMode
          ? "Google Sign-In requires a configured Supabase project. Click 'Enter Local Preview Mode' above for local development."
          : "Google Sign-In is unavailable because Supabase credentials are not configured."
      );
      return;
    }
    setGoogleLoading(true);

    try {
      const host = window.location.hostname;
      const isPrivateLanIp =
        /^192\.168\./.test(host) ||
        /^10\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
      if (isPrivateLanIp) {
        setErrorMessage(
          "Google Sign-In is blocked by Google on local Wi-Fi IP addresses (192.168.x.x). Please sign in with your administrator email and password here, or open the app via localhost/HTTPS."
        );
        setGoogleLoading(false);
        return;
      }

      const supabase = createClient();
      if (!supabase) {
        throw new Error("Authentication service is unavailable. Please check Supabase environment configuration.");
      }

      const initiateUrl = new URL("/api/auth/google", window.location.origin);
      if (redirectTarget && redirectTarget !== "/") {
        initiateUrl.searchParams.set("redirect", redirectTarget);
      }
      window.location.href = initiateUrl.toString();
    } catch (err: any) {
      setErrorMessage(err.message || "Google OAuth initialization failed.");
      setGoogleLoading(false);
    }
  };

  const handlePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryMessage(null);
    if (isLocalPreviewMode || isSupabasePlaceholder) {
      setRecoveryMessage({
        type: "error",
        text: isLocalPreviewMode
          ? "Password recovery requires a configured Supabase project. Use 'Enter Local Preview Mode' on the sign-in card for local development."
          : "Password recovery is unavailable because Supabase credentials are not configured.",
      });
      return;
    }
    const trimmed = recoveryEmail.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setRecoveryMessage({ type: "error", text: "Please enter a valid administrator email address." });
      return;
    }

    setRecoveryLoading(true);
    try {
      const supabase = createClient();
      if (!supabase) {
        throw new Error("Authentication service is unavailable.");
      }

      const resetUrl = new URL("/ops/gateway", window.location.origin).toString();
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: resetUrl,
      });

      if (error) {
        const msg = error.message || "Unable to send password recovery email.";
        const isCooldown =
          msg.toLowerCase().includes("security purposes") ||
          msg.toLowerCase().includes("rate limit") ||
          msg.toLowerCase().includes("once every");
        setRecoveryMessage({
          type: "error",
          text: isCooldown
            ? `${msg} (Please wait ~60 seconds before requesting another email, and check your inbox/spam for the link already sent.)`
            : msg,
        });
      } else {
        setRecoveryMessage({
          type: "success",
          text: `If an authorized administrator account is associated with ${trimmed}, password recovery instructions have been sent. Please check your inbox.`,
        });
      }
    } catch (err: any) {
      setRecoveryMessage({
        type: "error",
        text: err.message || "Unable to send password recovery email.",
      });
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordResetMessage(null);

    if (isLocalPreviewMode || isSupabasePlaceholder) {
      setPasswordResetMessage({
        type: "error",
        text: "Password updates require a configured Supabase project.",
      });
      return;
    }

    if (newPassword.length < 8) {
      setPasswordResetMessage({
        type: "error",
        text: "Password must be at least 8 characters long.",
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordResetMessage({
        type: "error",
        text: "Passwords do not match. Please re-enter them.",
      });
      return;
    }

    setPasswordResetLoading(true);
    try {
      const supabase = createClient();
      if (!supabase) {
        throw new Error("Authentication service is unavailable.");
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPasswordResetMessage({
          type: "error",
          text: error.message || "Failed to update password.",
        });
        return;
      }

      setPasswordResetMessage({
        type: "success",
        text: "Password updated! Redirecting you to the dashboard...",
      });
      setTimeout(() => {
        setPasswordResetOpen(false);
        router.replace(redirectTarget);
        router.refresh();
      }, 900);
    } catch (err: any) {
      setPasswordResetMessage({
        type: "error",
        text: err.message || "Unable to update password.",
      });
    } finally {
      setPasswordResetLoading(false);
    }
  };

  const isAnyLoading = emailLoading || googleLoading || previewLoading;

  if (checkingExistingSession) {
    return (
      <BrandedInitScreen
        message="Checking existing session"
        subMessage="Connecting to SketchHUB administrator gateway"
      />
    );
  }

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col justify-between overflow-x-hidden bg-[#FFF9EF] text-[#172033] selection:bg-[#FFD600] selection:text-[#172033]">
      {/* Decorative Memphis Geometric Background Accents */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none">
        {/* Top-left Coral & Yellow quarter-circles */}
        <svg viewBox="0 0 180 180" fill="none" className="absolute -top-6 -left-6 h-32 w-32 sm:h-44 sm:w-44 opacity-90">
          <path d="M 0 0 L 120 0 A 120 120 0 0 1 0 120 Z" fill="#FFD600" />
          <path d="M 0 0 L 68 0 A 68 68 0 0 1 0 68 Z" fill="#F04438" />
        </svg>

        {/* Bottom-right Cobalt & Dot Matrix */}
        <svg viewBox="0 0 220 180" fill="none" className="absolute -bottom-4 -right-4 h-36 w-44 sm:h-48 sm:w-56 opacity-90">
          <path d="M 220 180 L 100 180 A 120 120 0 0 1 220 60 Z" fill="#1769E8" />
          <circle cx="96" cy="134" r="24" fill="#FFD600" />
          {[0, 1, 2, 3].map((c) =>
            [0, 1, 2].map((r) => (
              <circle
                key={`gw-dot-${c}-${r}`}
                cx={118 + c * 14}
                cy={24 + r * 14}
                r="2.2"
                fill="#172033"
              />
            ))
          )}
        </svg>
      </div>

      {/* Top Memphis Header Bar */}
      <header className="relative z-20 w-full border-b border-[#E8E1D1] bg-[#FFFDF7]/95 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MemphisBrandStarburst size={26} />
            <span className="text-lg font-black tracking-tight text-[#172033]">
              SketchHUB
            </span>
            <span className="inline-flex items-center rounded-full bg-[#FFD600] border border-[#E5C200] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#172033]">
              OPS
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setNavNotice("For login support or credential reset, email ops-support@sketch.org.");
              setTimeout(() => setNavNotice(null), 5000);
            }}
            className="min-h-[38px] rounded-full border border-[#DDD6C5] bg-[#FFF9EF] px-3.5 text-[11px] font-bold text-[#172033] hover:bg-[#FAF4E6] transition-colors cursor-pointer"
          >
            Need Help?
          </button>
        </div>
      </header>

      {/* Feedback Notification Toast */}
      <AnimatePresence>
        {navNotice && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-20 right-4 sm:right-8 z-50 max-w-sm rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] pl-4 pr-2 py-2.5 text-xs font-medium text-[#172033] shadow-lg flex items-center justify-between gap-2"
          >
            <span>{navNotice}</span>
            <button
              type="button"
              onClick={() => setNavNotice(null)}
              aria-label="Dismiss notification"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#5C6475] hover:text-[#172033] cursor-pointer rounded-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Memphis Sign-in Card */}
      <main className="relative z-10 w-full flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
        <div className="relative w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 sm:p-8">
          <MemphisCornerAccent variant="sunburst" className="h-12 w-12" />

          {/* Brand Header */}
          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF9EF] border border-[#DDD6C5]">
              <MemphisBrandStarburst size={28} />
            </div>

            <div className="flex items-center justify-center gap-2">
              <h1 className="text-2xl sm:text-[26px] font-black tracking-tight text-[#172033]">
                SketchHUB
              </h1>
              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-[#F04438] text-[10px] font-black tracking-wider text-[#FFFDF7] uppercase">
                OPS
              </span>
            </div>

            <p className="mt-1 text-[11px] font-bold tracking-[0.18em] uppercase text-[#5C6475]">
              Campus Event Operations
            </p>
          </div>

          {/* Dynamic Error Banner */}
          <AnimatePresence>
            {errorMessage && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, height: 0, marginTop: 0 }}
                animate={{ opacity: 1, height: "auto", marginTop: 16 }}
                exit={{ opacity: 0, height: 0, marginTop: 0 }}
                className="relative z-10 w-full overflow-hidden text-left"
              >
                <div className="flex items-start gap-2.5 rounded-xl border border-[#F04438]/35 bg-[#FEE2E2]/50 p-3.5 text-left">
                  <AlertCircle className="h-4 w-4 text-[#F04438] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#991B1B] leading-relaxed font-medium flex-1">
                    {errorMessage}
                  </p>
                  <button
                    type="button"
                    onClick={() => setErrorMessage(null)}
                    aria-label="Dismiss error"
                    className="p-1 text-[#991B1B]/70 hover:text-[#991B1B] cursor-pointer rounded-lg"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Local Preview Mode Quick Entry (Development Only) */}
          {isLocalPreviewMode && (
            <div className="relative z-10 w-full mt-5 rounded-xl border-2 border-[#172033] bg-[#FFF9EF] p-3.5 text-left">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#172033]">
                  <Sparkles className="h-3.5 w-3.5 text-[#172033]" />
                  Local Preview Mode
                </span>
                <span className="rounded-full bg-[#FFD600] border border-[#172033]/20 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#172033]">
                  Dev Only
                </span>
              </div>
              <p className="text-[11px] text-[#5C6475] leading-relaxed mb-3">
                Running with offline mock data. Enter the admin dashboard directly without Supabase credentials.
              </p>
              <button
                type="button"
                onClick={handlePreviewLogin}
                disabled={isAnyLoading}
                className="w-full h-11 rounded-full bg-[#FFD600] hover:bg-[#F5CC00] active:scale-[0.99] border-2 border-[#172033] text-[#172033] font-black text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {previewLoading ? (
                  <>
                    <div className="h-4 w-4 border-2 border-[#172033] border-t-transparent rounded-full animate-spin" />
                    <span>Entering Preview Mode...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Local Preview Mode</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          )}

          {/* Sign-In Form */}
          <form onSubmit={handleSignIn} noValidate className="relative z-10 w-full mt-6 space-y-4">
            <div className="text-left">
              <label
                htmlFor="email-input"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#172033] mb-1.5"
              >
                Administrator Email
              </label>
              <div className="relative flex items-center">
                <input
                  id="email-input"
                  type="email"
                  required
                  autoComplete="email"
                  disabled={isAnyLoading}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  aria-invalid={Boolean(emailError)}
                  aria-describedby={emailError ? "email-error" : undefined}
                  placeholder="admin@sketch.org"
                  className="h-12 w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] pl-11 pr-4 text-xs sm:text-sm font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:bg-[#FFFDF7] focus:border-[#1769E8] focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 disabled:opacity-60"
                />
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475] pointer-events-none" />
              </div>
              {emailError && (
                <p id="email-error" role="alert" className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
                  {emailError}
                </p>
              )}
            </div>

            <div className="text-left">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password-input"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[#172033]"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryOpen(true);
                    setRecoveryMessage(null);
                    setRecoveryEmail(email);
                  }}
                  className="text-[11px] font-bold text-[#1769E8] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  id="password-input"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  disabled={isAnyLoading}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                  }}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? "password-error" : undefined}
                  placeholder="Enter your password"
                  className="h-12 w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] pl-11 pr-12 text-xs sm:text-sm font-medium text-[#172033] placeholder:text-[#7A8394] transition-colors focus:bg-[#FFFDF7] focus:border-[#1769E8] focus:outline-none focus:ring-2 focus:ring-[#1769E8]/20 disabled:opacity-60"
                />
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C6475] pointer-events-none" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#5C6475] hover:text-[#172033] transition-colors rounded-lg cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p id="password-error" role="alert" className="mt-1.5 text-xs font-semibold text-[#B91C1C]">
                  {passwordError}
                </p>
              )}
            </div>

            {/* Primary Ink Navy Submission Button */}
            <button
              type="submit"
              disabled={isAnyLoading}
              className="w-full h-12 rounded-full bg-[#172033] hover:bg-[#24304A] active:scale-[0.99] text-[#FFFDF7] font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {emailLoading ? (
                <div className="flex items-center gap-2">
                  <div className="h-4 w-4 border-2 border-[#FFFDF7] border-t-transparent rounded-full animate-spin" />
                  <span>Signing in...</span>
                </div>
              ) : (
                <>
                  <span>Sign in to Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative z-10 w-full my-5 flex items-center justify-center">
            <span className="flex-1 h-[1px] bg-[#E8E1D1]" />
            <span className="px-3 text-[10px] font-extrabold tracking-[0.18em] uppercase text-[#5C6475]">
              or
            </span>
            <span className="flex-1 h-[1px] bg-[#E8E1D1]" />
          </div>

          {/* Clean Google Sign-In Button */}
          <div className="relative z-10 w-full">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isAnyLoading}
              className="w-full h-11 rounded-full border border-[#DDD6C5] bg-[#FFFDF7] hover:bg-[#FAF4E6] hover:border-[#C9C0AC] active:scale-[0.99] text-[#172033] font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            >
              {googleLoading ? (
                <div className="h-4 w-4 border-2 border-[#172033] border-t-transparent rounded-full animate-spin" />
              ) : (
                <GoogleIcon className="h-4 w-4" />
              )}
              <span>{googleLoading ? "Connecting to Google..." : "Continue with Google"}</span>
            </button>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-20 w-full border-t border-[#E8E1D1] bg-[#FFFDF7] px-4 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between text-[#5C6475] gap-2 text-[10.5px] font-bold tracking-[0.14em] uppercase">
        <span>EVENTS · PEOPLE · IDEAS</span>
        <span className="inline-flex items-center gap-1.5 text-[#172033]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#22A06B]" />
          <span>Authorized Administrators Only</span>
        </span>
      </footer>

      {/* Password Recovery Modal */}
      <AnimatePresence>
        {recoveryOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRecoveryOpen(false)}
              className="fixed inset-0 bg-[#172033]/50 backdrop-blur-xs"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="recovery-modal-title"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 text-[#172033] shadow-2xl text-left"
            >
              <MemphisCornerAccent variant="coral" className="h-10 w-10" />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <h3 id="recovery-modal-title" className="text-lg font-black tracking-tight text-[#172033]">
                    Reset Administrator Password
                  </h3>
                  <p className="mt-1 text-xs text-[#5C6475] leading-relaxed">
                    Enter your authorized administrator email address. We will send a secure reset link.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRecoveryOpen(false)}
                  aria-label="Close modal"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#5C6475] hover:text-[#172033] rounded-xl cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {recoveryMessage && (
                <div
                  role={recoveryMessage.type === "error" ? "alert" : "status"}
                  className={`relative z-10 mt-4 rounded-xl border p-3 text-xs flex items-start gap-2.5 ${
                    recoveryMessage.type === "success"
                      ? "border-[#22A06B]/30 bg-[#DCFCE7] text-[#166534]"
                      : "border-[#F04438]/30 bg-[#FEE2E2]/60 text-[#991B1B]"
                  }`}
                >
                  {recoveryMessage.type === "success" ? (
                    <Check className="h-4 w-4 text-[#22A06B] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-[#F04438] shrink-0 mt-0.5" />
                  )}
                  <p className="leading-relaxed font-medium">{recoveryMessage.text}</p>
                </div>
              )}

              <form onSubmit={handlePasswordRecovery} noValidate className="relative z-10 mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="recovery-email"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#172033] mb-1.5"
                  >
                    Administrator Email
                  </label>
                  <input
                    id="recovery-email"
                    type="email"
                    required
                    value={recoveryEmail}
                    onChange={(e) => setRecoveryEmail(e.target.value)}
                    placeholder="alex.morgan@sketch.org"
                    className="h-11 w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-3.5 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] focus:border-[#1769E8] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setRecoveryOpen(false)}
                    className="min-h-[40px] px-4 py-2 rounded-full border border-[#DDD6C5] text-xs font-bold text-[#5C6475] hover:text-[#172033] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={recoveryLoading}
                    className="min-h-[40px] px-5 py-2 rounded-full bg-[#172033] hover:bg-[#24304A] text-xs font-bold text-[#FFFDF7] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {recoveryLoading ? "Sending link..." : "Send Reset Link"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Set New Password Modal (Recovery Callback) */}
      <AnimatePresence>
        {passwordResetOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#172033]/50 backdrop-blur-xs"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-password-modal-title"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] p-6 text-[#172033] shadow-2xl text-left"
            >
              <MemphisCornerAccent variant="cobalt" className="h-10 w-10" />
              <div className="relative z-10 flex items-start justify-between gap-2">
                <div>
                  <h3 id="reset-password-modal-title" className="text-lg font-black tracking-tight text-[#172033]">
                    Set New Password
                  </h3>
                  <p className="mt-1 text-xs text-[#5C6475] leading-relaxed">
                    Create a new administrator password so you can sign in from any browser or mobile device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPasswordResetOpen(false)}
                  aria-label="Close modal"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#5C6475] hover:text-[#172033] rounded-xl cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {passwordResetMessage && (
                <div
                  role={passwordResetMessage.type === "error" ? "alert" : "status"}
                  className={`relative z-10 mt-4 rounded-xl border p-3 text-xs flex items-start gap-2.5 ${
                    passwordResetMessage.type === "success"
                      ? "border-[#22A06B]/30 bg-[#DCFCE7] text-[#166534]"
                      : "border-[#F04438]/30 bg-[#FEE2E2]/60 text-[#991B1B]"
                  }`}
                >
                  {passwordResetMessage.type === "success" ? (
                    <Check className="h-4 w-4 text-[#22A06B] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-[#F04438] shrink-0 mt-0.5" />
                  )}
                  <p className="leading-relaxed font-medium">{passwordResetMessage.text}</p>
                </div>
              )}

              <form onSubmit={handleSetNewPassword} noValidate className="relative z-10 mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#172033] mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="h-11 w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-3.5 pr-12 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] focus:border-[#1769E8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-0 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#5C6475] hover:text-[#172033] cursor-pointer"
                      aria-label={showNewPassword ? "Hide password" : "Show password"}
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#172033] mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="confirm-new-password"
                    type={showNewPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="h-11 w-full rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-3.5 text-xs font-medium text-[#172033] placeholder:text-[#7A8394] focus:border-[#1769E8] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setPasswordResetOpen(false)}
                    className="min-h-[40px] px-4 py-2 rounded-full border border-[#DDD6C5] text-xs font-bold text-[#5C6475] hover:text-[#172033] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={passwordResetLoading}
                    className="min-h-[40px] px-5 py-2 rounded-full bg-[#172033] hover:bg-[#24304A] text-xs font-bold text-[#FFFDF7] transition-all cursor-pointer disabled:opacity-60"
                  >
                    {passwordResetLoading ? "Saving..." : "Update Password"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function OpsGatewayPage() {
  return (
    <Suspense
      fallback={
        <BrandedInitScreen
          message="Loading workspace"
          subMessage="Preparing SketchHUB interface"
        />
      }
    >
      <OpsGatewayForm />
    </Suspense>
  );
}
