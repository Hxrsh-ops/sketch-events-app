"use client";

import { useState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Calendar,
  Users,
  Ticket,
  Loader2,
  X,
  ArrowRight,
  QrCode,
  FileBadge,
  Sliders,
  BarChart3,
} from "lucide-react";
import { globalSearchAction, GlobalSearchOutput } from "@/app/actions/search-actions";
import { Badge } from "@/components/ui/badge";
import { ModalPortal } from "@/components/ui/modal-portal";

const QUICK_JUMP_MODULES = [
  { label: "Events", href: "/events", icon: Calendar, tone: "bg-[#FEF08A] text-[#854D0E]" },
  { label: "Participants", href: "/participants", icon: Users, tone: "bg-[#EDE9FE] text-[#4C1D95]" },
  { label: "Attendance", href: "/attendance", icon: QrCode, tone: "bg-[#DCFCE7] text-[#166534]" },
  { label: "Certificates", href: "/certificates", icon: FileBadge, tone: "bg-[#FEE2E2] text-[#B91C1C]" },
  { label: "Ticket Studio", href: "/studio", icon: Sliders, tone: "bg-[#DBEAFE] text-[#1E40AF]" },
  { label: "Analytics", href: "/analytics", icon: BarChart3, tone: "bg-[#F4EDE0] text-[#172033]" },
] as const;

interface GlobalSearchDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GlobalSearchDialog({ isOpen, onClose }: GlobalSearchDialogProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchOutput | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Focus input when dialog opens and restore focus on close
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const t = window.setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
      return () => window.clearTimeout(t);
    } else {
      setQuery("");
      setResults(null);
      setError(null);
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
    }
  }, [isOpen]);

  // Handle global shortcut Ctrl+K / Cmd+K, Escape, and modal Tab focus trap
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isOpen) {
          onClose();
        }
      } else if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        onClose();
      } else if (e.key === "Tab" && isOpen && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
          return;
        }
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Debounced search query
  useEffect(() => {
    if (!isOpen) return;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setError(null);
      return;
    }

    const timer = setTimeout(() => {
      startTransition(async () => {
        try {
          const res = await globalSearchAction({ query: trimmed });
          if (res.success && res.data) {
            setResults(res.data);
            setError(null);
            setSelectedIndex(0);
          } else {
            setError(res.message || "Failed to fetch search results.");
            setResults(null);
          }
        } catch {
          setError("Network error while searching.");
          setResults(null);
        }
      });
    }, 250);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  // Flattened items for keyboard arrow navigation
  const flatItems: Array<{
    type: "event" | "participant" | "pass";
    id: string;
    href: string;
  }> = [];

  if (results) {
    results.events.forEach((e) =>
      flatItems.push({ type: "event", id: e.id, href: `/events/${e.id}` })
    );
    results.participants.forEach((p) =>
      flatItems.push({
        type: "participant",
        id: p.id,
        href: `/events/${p.eventId}`,
      })
    );
    results.passes.forEach((pass) =>
      flatItems.push({
        type: "pass",
        id: pass.id,
        href: `/attendance?event=${pass.eventId}&code=${encodeURIComponent(pass.registrationId)}`,
      })
    );
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const current = flatItems[selectedIndex];
      if (current) {
        onClose();
        router.push(current.href);
      }
    }
  };

  const navigateTo = (href: string) => {
    onClose();
    router.push(href);
  };

  if (!isOpen) return null;

  let flatIndexCounter = 0;

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="fixed inset-0 z-[100] flex min-h-screen w-screen items-start justify-center pt-10 sm:pt-24 px-3 sm:px-4 bg-[#172033]/45 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl rounded-2xl border-[1.5px] border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] shadow-2xl overflow-hidden transition-all duration-150 animate-in zoom-in-95"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Sunburst Yellow Memphis Top Accent Bar */}
        <div className="h-1.5 w-full bg-[#FFD600]" aria-hidden="true" />

        {/* Search Input Bar */}
        <div className="relative flex items-center gap-2 border-b border-[#E8E1D1] px-3.5 sm:px-4 py-3 bg-[#FFFDF7]">
          <Search className="h-4 w-4 shrink-0 stroke-[2.2] text-[#5C6475]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, participants, ticket IDs..."
            className="flex-1 min-w-0 bg-transparent text-sm font-medium text-[#172033] placeholder:text-[#5C6475]/80 focus:outline-none"
            aria-label="Global search input"
          />
          {isPending ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#5C6475]" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults(null);
                inputRef.current?.focus();
              }}
              className="inline-flex h-7 px-2 items-center justify-center rounded-full border border-[#DDD6C5] bg-[#FFF9EF] text-[11px] font-bold text-[#5C6475] hover:text-[#172033] hover:bg-[#F7F1E3] transition-colors shrink-0"
              aria-label="Clear query"
            >
              Clear
            </button>
          ) : null}
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-lg border border-[#DDD6C5] bg-[#FFF9EF] px-2 py-1 text-[10px] font-bold text-[#5C6475] select-none shrink-0">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] text-[#172033] hover:bg-[#F7F1E3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
            aria-label="Close search dialog"
          >
            <X className="h-4 w-4 stroke-[2.2]" />
          </button>
        </div>

        {/* Results Body */}
        <div className="max-h-[65vh] sm:max-h-[60vh] overflow-y-auto p-3.5 sm:p-4 space-y-4 bg-[#FFFDF7]">
          {/* Quick-Jump Memphis Module Pills when query is empty/short */}
          {query.trim().length < 2 && !error && (
            <div className="space-y-3 py-1">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-[#5C6475]">
                  Quick Jump Modules
                </span>
                <span className="text-[11px] font-medium text-[#5C6475]">
                  Type 2+ chars to search records
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {QUICK_JUMP_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  return (
                    <button
                      key={mod.href}
                      type="button"
                      onClick={() => navigateTo(mod.href)}
                      className="group flex items-center gap-2.5 rounded-xl border border-[#DDD6C5] bg-[#FFF9EF] px-3 py-2.5 text-left transition-colors hover:border-[#E5C200] hover:bg-[#FFD600]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30"
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${mod.tone}`}
                      >
                        <Icon className="h-3.5 w-3.5 stroke-[2.2]" />
                      </span>
                      <span className="text-xs font-bold text-[#172033] truncate">
                        {mod.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="p-3.5 rounded-xl border border-[#F04438]/30 bg-[#FEE2E2]/60 text-[#B91C1C] text-xs font-semibold">
              {error}
            </div>
          )}

          {/* No Results */}
          {results && results.totalMatches === 0 && !isPending && (
            <div className="py-8 text-center text-xs text-[#5C6475]">
              <p className="font-bold text-[#172033]">No matches found</p>
              <p className="mt-1">No events, participants, or passes matched &ldquo;{query}&rdquo;.</p>
            </div>
          )}

          {/* Events Category */}
          {results && results.events.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#5C6475]">
                Events ({results.events.length})
              </div>
              <div className="mt-1 space-y-1">
                {results.events.map((e) => {
                  const itemIndex = flatIndexCounter++;
                  const isSelected = selectedIndex === itemIndex;
                  return (
                    <div
                      key={`ev-${e.id}`}
                      onClick={() => navigateTo(`/events/${e.id}`)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition-colors border ${
                        isSelected
                          ? "bg-[#172033] text-[#FFFDF7] border-[#172033]"
                          : "border-transparent hover:bg-[#FFF9EF] hover:border-[#DDD6C5] text-[#172033]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Calendar className={`h-4 w-4 shrink-0 ${isSelected ? "text-[#FFD600]" : "text-[#5C6475]"}`} />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{e.title}</p>
                          <p className={`text-[11px] truncate ${isSelected ? "text-[#FFFDF7]/80" : "text-[#5C6475]"}`}>
                            {e.venue} • {e.category}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-bold capitalize shrink-0 ml-2 rounded-full ${
                          isSelected
                            ? "border-[#FFFDF7]/30 text-[#FFFDF7]"
                            : "border-[#DDD6C5] bg-[#FFF9EF] text-[#172033]"
                        }`}
                      >
                        {e.lifecycle}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Participants Category */}
          {results && results.participants.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#5C6475]">
                Participants ({results.participants.length})
              </div>
              <div className="mt-1 space-y-1">
                {results.participants.map((p) => {
                  const itemIndex = flatIndexCounter++;
                  const isSelected = selectedIndex === itemIndex;
                  return (
                    <div
                      key={`part-${p.id}`}
                      onClick={() => navigateTo(`/events/${p.eventId}`)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition-colors border ${
                        isSelected
                          ? "bg-[#172033] text-[#FFFDF7] border-[#172033]"
                          : "border-transparent hover:bg-[#FFF9EF] hover:border-[#DDD6C5] text-[#172033]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Users className={`h-4 w-4 shrink-0 ${isSelected ? "text-[#FFD600]" : "text-[#5C6475]"}`} />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{p.name}</p>
                          <p className={`text-[11px] truncate ${isSelected ? "text-[#FFFDF7]/80" : "text-[#5C6475]"}`}>
                            {p.email} • {p.eventTitle}
                          </p>
                        </div>
                      </div>
                      <span className={`font-mono text-[10px] font-semibold shrink-0 ml-2 ${isSelected ? "text-[#FFD600]" : "text-[#5C6475]"}`}>
                        {p.registrationId}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Passes Category */}
          {results && results.passes.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#5C6475]">
                Passes & Ticket Credentials ({results.passes.length})
              </div>
              <div className="mt-1 space-y-1">
                {results.passes.map((pass) => {
                  const itemIndex = flatIndexCounter++;
                  const isSelected = selectedIndex === itemIndex;
                  return (
                    <div
                      key={`pass-${pass.id}`}
                      onClick={() =>
                        navigateTo(
                          `/attendance?event=${pass.eventId}&code=${encodeURIComponent(pass.registrationId)}`
                        )
                      }
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition-colors border ${
                        isSelected
                          ? "bg-[#172033] text-[#FFFDF7] border-[#172033]"
                          : "border-transparent hover:bg-[#FFF9EF] hover:border-[#DDD6C5] text-[#172033]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Ticket className={`h-4 w-4 shrink-0 ${isSelected ? "text-[#FFD600]" : "text-[#5C6475]"}`} />
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {pass.attendeeName} ({pass.registrationId})
                          </p>
                          <p className={`text-[11px] truncate ${isSelected ? "text-[#FFFDF7]/80" : "text-[#5C6475]"}`}>
                            Token: {pass.qrCredentialId} • {pass.eventTitle}
                          </p>
                        </div>
                      </div>
                      <span className={`shrink-0 flex items-center gap-1 text-[11px] font-bold ml-2 ${isSelected ? "text-[#FFD600]" : "text-[#1769E8]"}`}>
                        <span>Check In</span>
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer shortcuts hint — Desktop only */}
        <div className="hidden sm:flex border-t border-[#E8E1D1] px-4 py-2.5 bg-[#FFF9EF] items-center justify-between text-[11px] font-medium text-[#5C6475]">
          <div className="flex items-center gap-3.5">
            <span>
              <kbd className="font-bold text-[#172033]">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-bold text-[#172033]">↵</kbd> Open
            </span>
            <span>
              <kbd className="font-bold text-[#172033]">esc</kbd> Dismiss
            </span>
          </div>
          <span className="font-bold text-[#172033]">SketchHUB Universal Search</span>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
