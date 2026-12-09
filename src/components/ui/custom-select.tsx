"use client";

import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  useId,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search, X } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
}

interface CustomSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  error?: string;
  className?: string;
  disabled?: boolean;
  variant?: "default" | "retro";
  searchable?: boolean;
  searchPlaceholder?: string;
}

interface PortalPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

export function CustomSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  label,
  error,
  className,
  disabled = false,
  variant = "default",
  searchable,
  searchPlaceholder = "Search options...",
}: CustomSelectProps) {
  const isRetro = variant === "retro";
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [portalPos, setPortalPos] = useState<PortalPosition | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  const selectedOption = options.find((opt) => opt.value === value);

  // Enable search automatically if options > 6 or if options have groupings
  const hasGrouping = useMemo(() => options.some((opt) => Boolean(opt.group)), [options]);
  const isSearchable = searchable ?? (options.length > 6 || hasGrouping);

  // Filter options by search query
  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase().trim();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q)) ||
        (opt.description && opt.description.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  // Group filtered options while preserving group order
  const groupedOptions = useMemo(() => {
    if (!hasGrouping) {
      return [{ name: "", options: filteredOptions }];
    }

    const map = new Map<string, SelectOption[]>();
    for (const opt of filteredOptions) {
      const g = opt.group || "Other";
      if (!map.has(g)) {
        map.set(g, []);
      }
      map.get(g)!.push(opt);
    }

    const groups: { name: string; options: SelectOption[] }[] = [];
    for (const [name, opts] of map.entries()) {
      groups.push({ name, options: opts });
    }
    return groups;
  }, [filteredOptions, hasGrouping]);

  // Reset highlighted index when search query changes
  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery]);

  // Compute dynamic fixed viewport position for portal popover (with flip-up near bottom)
  const updatePosition = useCallback(() => {
    const trigger = triggerButtonRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const GAP = 6;
    const MARGIN = 12;

    const spaceBelow = vh - rect.bottom - MARGIN;
    const spaceAbove = rect.top - MARGIN;
    const desiredHeight = Math.min(360, options.length * 40 + (isSearchable ? 64 : 20));
    const openUp = spaceBelow < Math.min(desiredHeight, 240) && spaceAbove > spaceBelow;

    const maxWidth = vw - MARGIN * 2;
    const width = Math.min(Math.max(rect.width, 180), maxWidth);
    const left = Math.min(Math.max(MARGIN, rect.left), Math.max(MARGIN, vw - width - MARGIN));

    if (openUp) {
      setPortalPos({
        left,
        width,
        bottom: vh - rect.top + GAP,
        maxHeight: Math.max(150, Math.min(380, spaceAbove - GAP)),
        placement: "top",
      });
    } else {
      setPortalPos({
        left,
        width,
        top: rect.bottom + GAP,
        maxHeight: Math.max(150, Math.min(380, spaceBelow - GAP)),
        placement: "bottom",
      });
    }
  }, [options.length, isSearchable]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  // Reposition portal on scroll (capture phase catches scrollable ancestors) & resize
  useEffect(() => {
    if (!isOpen) return;
    const handleReposition = () => updatePosition();
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [isOpen, updatePosition]);

  // Click outside (checking both trigger container & portal menu) + Escape to close
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
      }
    };

    const handleDocumentKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
        triggerButtonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [isOpen]);

  // Open initialization: highlight selected option and focus search input
  useEffect(() => {
    if (isOpen) {
      const initialIdx = filteredOptions.findIndex((opt) => opt.value === value);
      const targetIdx = initialIdx >= 0 ? initialIdx : 0;
      setHighlightedIndex(targetIdx);

      const timer = setTimeout(() => {
        if (isSearchable && searchInputRef.current) {
          searchInputRef.current.focus();
        }
        const container = listRef.current;
        const target = optionRefs.current[targetIdx];
        if (container && target) {
          const containerRect = container.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          const headerOffset = 38;
          if (
            targetRect.top - headerOffset < containerRect.top ||
            targetRect.bottom > containerRect.bottom
          ) {
            container.scrollTop = target.offsetTop - container.offsetTop - headerOffset;
          }
        }
      }, 40);

      return () => clearTimeout(timer);
    } else {
      setSearchQuery("");
      optionRefs.current = [];
    }
  }, [isOpen, value, isSearchable]);

  // Prevent background page scrolling and Lenis interference during mouse-wheel and touchpad scroll
  useEffect(() => {
    if (!isOpen) return;
    const listEl = listRef.current;
    if (!listEl) return;

    const handleWheel = (e: WheelEvent) => {
      e.stopPropagation();

      const { scrollTop, scrollHeight, clientHeight } = listEl;
      const deltaY = e.deltaY;
      const isAtTop = scrollTop <= 0 && deltaY < 0;
      const isAtBottom = scrollTop + clientHeight >= scrollHeight - 1 && deltaY > 0;

      if (isAtTop || isAtBottom) {
        e.preventDefault();
      }
    };

    listEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      listEl.removeEventListener("wheel", handleWheel);
    };
  }, [isOpen]);

  // Auto scroll highlighted item into view inside the dropdown options container
  useEffect(() => {
    if (!isOpen) return;
    const target = optionRefs.current[highlightedIndex];
    const container = listRef.current;
    if (!container || !target) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const headerBuffer = 38;

    if (targetRect.top - headerBuffer < containerRect.top) {
      container.scrollTop -= containerRect.top - (targetRect.top - headerBuffer);
    } else if (targetRect.bottom > containerRect.bottom) {
      container.scrollTop += targetRect.bottom - containerRect.bottom;
    }
  }, [highlightedIndex, isOpen]);

  // Select an option and close dropdown
  const selectOption = useCallback(
    (val: string) => {
      onChange(val);
      setIsOpen(false);
      setSearchQuery("");
      triggerButtonRef.current?.focus();
    },
    [onChange]
  );

  // Keyboard navigation logic
  const handleKeyNavigation = (e: React.KeyboardEvent) => {
    if (disabled) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) => (prev + 1 < filteredOptions.length ? prev + 1 : 0));
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        setHighlightedIndex((prev) =>
          prev - 1 >= 0 ? prev - 1 : Math.max(0, filteredOptions.length - 1)
        );
      }
    } else if (e.key === "Home") {
      if (
        isOpen &&
        (e.currentTarget !== searchInputRef.current || searchQuery === "" || e.ctrlKey)
      ) {
        e.preventDefault();
        setHighlightedIndex(0);
      }
    } else if (e.key === "End") {
      if (
        isOpen &&
        (e.currentTarget !== searchInputRef.current || searchQuery === "" || e.ctrlKey)
      ) {
        e.preventDefault();
        setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else if (filteredOptions[highlightedIndex]) {
        selectOption(filteredOptions[highlightedIndex].value);
      } else if (
        filteredOptions.length === 0 &&
        options.some((o) => o.value.toLowerCase() === "other")
      ) {
        selectOption("Other");
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      triggerButtonRef.current?.focus();
    }
  };

  // Track global index across groups for 1:1 option navigation
  let optionCounter = 0;

  const portalMenu =
    mounted && typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {isOpen && portalPos && (
              <motion.div
                ref={menuRef}
                initial={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : portalPos.placement === "top" ? 4 : -4,
                  scale: shouldReduceMotion ? 1 : 0.98,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : portalPos.placement === "top" ? 4 : -4,
                  scale: shouldReduceMotion ? 1 : 0.98,
                }}
                transition={{ duration: shouldReduceMotion ? 0.05 : 0.14, ease: "easeOut" }}
                role="listbox"
                id={listboxId}
                data-lenis-prevent="true"
                data-lenis-prevent-wheel="true"
                data-lenis-prevent-touch="true"
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                style={{
                  position: "fixed",
                  left: portalPos.left,
                  width: portalPos.width,
                  top: portalPos.top,
                  bottom: portalPos.bottom,
                  maxHeight: portalPos.maxHeight,
                }}
                className={cn(
                  "z-[9999] overflow-hidden flex flex-col",
                  isRetro
                    ? "retro-dropdown rounded-2xl border-2 border-[#121212] bg-[#FFFDF7] shadow-brutal-card"
                    : "rounded-2xl border border-[#DDD6C5] bg-[#FFFDF7] text-[#172033] shadow-lg"
                )}
              >
                {/* Search Input Bar */}
                {isSearchable && (
                  <div
                    className={cn(
                      "p-2.5 border-b shrink-0",
                      isRetro
                        ? "border-[#121212]/15 bg-[#FFFDF7]"
                        : "border-[#E8E1D1] bg-[#FFFDF7]"
                    )}
                  >
                    <div className="relative flex items-center">
                      <Search
                        className={cn(
                          "absolute left-3 h-3.5 w-3.5 pointer-events-none",
                          isRetro ? "text-[#121212]/50" : "text-[#5C6475]"
                        )}
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyNavigation}
                        placeholder={searchPlaceholder}
                        className={cn(
                          "w-full pl-9 pr-8 py-2 text-xs rounded-xl outline-none transition-all",
                          isRetro
                            ? "border-2 border-[#121212] bg-white font-quicksand font-bold text-[#121212] placeholder:text-[#121212]/40 focus:ring-2 focus:ring-retro-pink shadow-brutal-flat"
                            : "border border-[#DDD6C5] bg-[#FFF9EF] text-[#172033] placeholder:text-[#5C6475] focus:border-[#172033]"
                        )}
                        onClick={(e) => e.stopPropagation()}
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSearchQuery("");
                            searchInputRef.current?.focus();
                          }}
                          className={cn(
                            "absolute right-2.5 p-1 rounded-full text-xs transition-colors",
                            isRetro
                              ? "text-[#121212]/60 hover:text-[#121212] hover:bg-[#F3ECD2]"
                              : "text-[#5C6475] hover:text-[#172033] hover:bg-[#F4EDE0]"
                          )}
                          aria-label="Clear search"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Scrollable Options List */}
                <div
                  ref={listRef}
                  data-lenis-prevent="true"
                  data-lenis-prevent-wheel="true"
                  data-lenis-prevent-touch="true"
                  tabIndex={-1}
                  className={cn(
                    "flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-1.5 space-y-0.5 focus:outline-none",
                    isRetro
                      ? "[scrollbar-color:rgba(18,18,18,0.3)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#121212]/30 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb:hover]:bg-[#121212]/50"
                      : "[scrollbar-color:rgba(23,32,51,0.22)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#DDD6C5] [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-[#C9C0AC]"
                  )}
                >
                  {filteredOptions.length === 0 ? (
                    <div className="py-6 px-4 text-center space-y-2">
                      <p
                        className={cn(
                          "text-xs",
                          isRetro
                            ? "font-quicksand font-bold text-[#121212]/70"
                            : "font-medium text-[#5C6475]"
                        )}
                      >
                        No options found matching &ldquo;{searchQuery}&rdquo;
                      </p>
                      {options.some((o) => o.value.toLowerCase() === "other") && (
                        <button
                          type="button"
                          onClick={() => selectOption("Other")}
                          className={cn(
                            "text-xs font-bold underline transition-colors",
                            isRetro
                              ? "text-retro-pink hover:text-retro-orange font-quicksand font-black"
                              : "text-[#1769E8] hover:text-[#172033]"
                          )}
                        >
                          Select &ldquo;Other&rdquo; to specify custom value &rarr;
                        </button>
                      )}
                    </div>
                  ) : (
                    groupedOptions.map((group, gIdx) => (
                      <div
                        key={group.name || `group-${gIdx}`}
                        className="space-y-0.5"
                        role="group"
                      >
                        {/* Group Header */}
                        {group.name && (
                          <div
                            className={cn(
                              "px-3 py-1.5 text-[10px] uppercase tracking-wider font-bold select-none sticky top-0 z-10",
                              isRetro
                                ? "font-quicksand font-black text-[#121212] bg-[#F7EFCF] border-2 border-[#121212] my-1.5 first:mt-0 rounded-xl shadow-brutal-flat"
                                : "text-[#5C6475] bg-[#F4EDE0] border border-[#E8E1D1] my-1.5 first:mt-0 rounded-lg"
                            )}
                          >
                            {group.name}
                          </div>
                        )}

                        {/* Group Options */}
                        {group.options.map((option) => {
                          const optionIndex = optionCounter++;
                          const isSelected = option.value === value;
                          const isHighlighted = optionIndex === highlightedIndex;

                          return (
                            <button
                              key={option.value}
                              ref={(el) => {
                                optionRefs.current[optionIndex] = el;
                              }}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => selectOption(option.value)}
                              onMouseEnter={() => setHighlightedIndex(optionIndex)}
                              className={cn(
                                "flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition-colors outline-none cursor-pointer",
                                isRetro
                                  ? isSelected
                                    ? "retro-option bg-retro-yellow text-[#121212] font-black border-2 border-[#121212] shadow-brutal-flat"
                                    : isHighlighted
                                      ? "retro-option bg-[#F7EFCF] text-[#121212] font-black border-2 border-[#121212] shadow-brutal-flat"
                                      : "retro-option text-[#121212] font-quicksand font-bold hover:bg-[#F3ECD2] hover:border-2 hover:border-[#121212]/30 border-2 border-transparent"
                                  : isSelected
                                    ? "bg-[#172033] text-[#FFFDF7] font-bold"
                                    : isHighlighted
                                      ? "bg-[#FFF4CC] text-[#172033] font-semibold"
                                      : "text-[#172033] font-medium hover:bg-[#FFF4CC]"
                              )}
                            >
                              <div className="flex flex-col pr-2 min-w-0">
                                <span
                                  className={cn(
                                    "truncate",
                                    isRetro && "font-quicksand font-bold text-xs"
                                  )}
                                >
                                  {option.label}
                                </span>
                                {option.description && (
                                  <span
                                    className={cn(
                                      "text-[10px] truncate",
                                      isRetro
                                        ? "text-[#121212]/70 font-semibold"
                                        : isSelected
                                          ? "text-[#FFFDF7]/75"
                                          : "text-[#5C6475]"
                                    )}
                                  >
                                    {option.description}
                                  </span>
                                )}
                              </div>
                              {isSelected && (
                                <Check
                                  className={cn(
                                    "h-4 w-4 shrink-0 ml-2 stroke-[2.5]",
                                    isRetro ? "text-[#121212] stroke-[3]" : "text-[#FFFDF7]"
                                  )}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className={cn("relative flex flex-col gap-1.5 w-full", className)} ref={containerRef}>
      {label && (
        <label
          className={
            isRetro
              ? "text-xs font-quicksand font-black uppercase tracking-wider text-[#121212] select-none"
              : "text-xs font-bold text-[#172033] select-none"
          }
        >
          {label}
        </label>
      )}

      {/* Trigger Button */}
      <button
        ref={triggerButtonRef}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyNavigation}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        className={cn(
          isRetro
            ? "retro-select-trigger flex h-12 w-full items-center justify-between rounded-xl border-2 border-[#121212] bg-[#FFFDF7] px-4 py-2.5 text-sm font-quicksand font-bold text-[#121212] shadow-brutal-flat transition-all outline-none hover:bg-[#F8F4EA] focus:ring-2 focus:ring-retro-pink focus:border-[#121212]"
            : "flex h-10 w-full items-center justify-between rounded-xl border border-[#DDD6C5] bg-[#FFFDF7] px-3.5 py-2 text-xs font-semibold text-[#172033] shadow-none transition-colors outline-none hover:border-[#172033]/40 focus:border-[#172033] focus:ring-2 focus:ring-[#FFD600]/60",
          disabled && "cursor-not-allowed opacity-55 bg-[#F4EDE0]",
          error && "border-[#F04438] focus:border-[#F04438] focus:ring-[#F04438]/30"
        )}
      >
        <span
          className={cn(
            "truncate text-left",
            isRetro ? "font-quicksand font-bold text-sm" : "font-semibold",
            !selectedOption &&
              (isRetro ? "text-[#121212]/50 font-semibold" : "text-[#5C6475] font-medium")
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            isRetro
              ? "h-4 w-4 text-[#121212] stroke-[2.5] transition-transform duration-200 shrink-0 ml-2"
              : "h-4 w-4 text-[#5C6475] stroke-[2] transition-transform duration-200 shrink-0 ml-2",
            isOpen && (isRetro ? "rotate-180 text-[#121212]" : "rotate-180 text-[#172033]")
          )}
        />
      </button>

      {portalMenu}

      {error && <p className="text-[11px] font-medium text-[#F04438]">{error}</p>}
    </div>
  );
}
