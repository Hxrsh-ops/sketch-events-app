"use client";

import { useId } from "react";
import {
  Info,
  Calendar,
  Globe,
  Mail,
  Phone,
  Hash,
  AlignLeft,
  FileText,
  CheckSquare,
  Radio,
  ChevronDown,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { CustomSelect } from "@/components/ui/custom-select";
import {
  RegistrationFormSchema,
  FormField,
  FormSection,
  ConditionalRule,
} from "@/types";

interface DynamicFormRendererProps {
  schema: RegistrationFormSchema;
  values: Record<string, unknown>;
  onChange: (fieldId: string, value: unknown) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
  isPreview?: boolean;
  variant?: "default" | "retro";
}

/**
 * Checks if a field should be visible according to its conditional rule
 */
export function isFieldVisible(
  field: FormField,
  formValues: Record<string, unknown>
): boolean {
  if (!field.conditional) return true;

  const { targetFieldId, operator, value } = field.conditional;
  const targetVal = formValues[targetFieldId];

  // If target hasn't been set yet
  if (targetVal === undefined || targetVal === null || targetVal === "") {
    if (operator === "not_equals") return true;
    return false;
  }

  const strTargetVal = String(targetVal).trim();
  const strExpectedVal = String(value).trim();

  switch (operator) {
    case "equals":
      return strTargetVal.toLowerCase() === strExpectedVal.toLowerCase();
    case "not_equals":
      return strTargetVal.toLowerCase() !== strExpectedVal.toLowerCase();
    case "contains":
      return strTargetVal.toLowerCase().includes(strExpectedVal.toLowerCase());
    default:
      return true;
  }
}

export function DynamicFormRenderer({
  schema,
  values,
  onChange,
  errors = {},
  disabled = false,
  isPreview = false,
  variant = "retro",
}: DynamicFormRendererProps) {
  const baseId = useId();
  const isRetro = variant === "retro";

  const getDefaultInputClass = (hasError?: boolean) =>
    `w-full h-11 rounded-xl border bg-white dark:bg-[#121417] px-3.5 text-sm text-[#17191C] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
      hasError
        ? "border-rose-500 ring-2 ring-rose-500/20"
        : "border-[#D0D5DD] dark:border-[#343A42] hover:border-[#98A2B3] dark:hover:border-[#4B5563] focus:border-[#17191C] dark:focus:border-[#F3F4F6] focus:ring-2 focus:ring-[#17191C]/10 dark:focus:ring-white/10"
    }`;

  if (!schema || !schema.sections || schema.sections.length === 0) {
    return (
      <div
        className={
          isRetro
            ? "rounded-2xl border-2 border-dashed border-ink/40 bg-cream-plus p-8 text-center text-xs font-quicksand font-bold text-ink/70"
            : "rounded-2xl border border-dashed border-[#E5E7EA] dark:border-[#30353A] p-8 text-center text-xs text-[#8A9098]"
        }
      >
        No registration fields have been added yet. Add fields from the library to build the form.
      </div>
    );
  }

  return (
    <div className={isRetro ? "space-y-6" : "space-y-6"}>
      {schema.sections.map((section, sIdx) => {
        // Filter fields that are visible
        const visibleFields = section.fields.filter((field) =>
          isFieldVisible(field, values)
        );

        const hasSectionDescription = Boolean(
          section.description && section.description.trim().length > 0
        );

        // If no fields are visible in this section, hide the section
        if (visibleFields.length === 0 && !hasSectionDescription) {
          return null;
        }

        return (
          <div
            key={section.id || `sec-${sIdx}`}
            className={
              isRetro
                ? "rounded-3xl border-2 border-[#121212] bg-[#FFFDF7] p-5 sm:p-8 shadow-[4px_4px_0_0_#121212] space-y-5 sm:space-y-6 min-w-0"
                : "rounded-2xl border border-[#E4E7EC] dark:border-[#2A2F36] bg-[#F8F9FB] dark:bg-[#16191D] p-4 sm:p-6 space-y-5 min-w-0"
            }
          >
            {/* Section Header */}
            {(section.title || hasSectionDescription) && (
              <div
                className={
                  isRetro
                    ? "border-b-2 border-[#121212]/15 pb-3.5"
                    : "border-b border-[#E4E7EC] dark:border-[#262B31] pb-3.5"
                }
              >
                {section.title && (
                  <h3
                    className={
                      isRetro
                        ? "font-peachy font-black text-xl sm:text-2xl text-[#121212] tracking-tight"
                        : "text-[15px] font-bold text-[#101828] dark:text-[#F3F4F6] tracking-tight"
                    }
                  >
                    {section.title}
                  </h3>
                )}
                {hasSectionDescription && (
                  <p
                    className={
                      isRetro
                        ? "mt-1.5 text-xs font-quicksand font-bold text-[#121212]/70 whitespace-pre-line leading-relaxed"
                        : "mt-1 text-xs text-[#667085] dark:text-[#9CA3AF] whitespace-pre-line leading-relaxed"
                    }
                  >
                    {section.description}
                  </p>
                )}
              </div>
            )}

            {/* Section Fields */}
            <div className={isRetro ? "space-y-5" : "space-y-5"}>
              {visibleFields.map((field) => {
                const fieldId = field.id;
                const value = values[fieldId];
                const error = errors[fieldId];
                const htmlId = `${baseId}-${fieldId}`;

                return (
                  <div key={fieldId} className={isRetro ? "space-y-2" : "space-y-1.5"}>
                    {/* Informational Callout Type */}
                    {field.type === "info" ? (
                      <div
                        className={
                          isRetro
                            ? "rounded-2xl border-2 border-ink bg-retro-yellow/20 p-4 space-y-2 shadow-brutal-flat"
                            : "rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-3.5 space-y-1.5"
                        }
                      >
                        <div className="flex items-center gap-2">
                          <Info
                            className={
                              isRetro
                                ? "h-4 w-4 text-ink shrink-0 stroke-[2.5]"
                                : "h-4 w-4 text-[#25292F] dark:text-[#E8EAED] shrink-0"
                            }
                          />
                          <h4
                            className={
                              isRetro
                                ? "font-quicksand font-black text-xs uppercase tracking-wider text-ink"
                                : "text-xs font-bold text-[#17191C] dark:text-[#F1F2F3]"
                            }
                          >
                            {field.label}
                          </h4>
                        </div>
                        {field.description && (
                          <p
                            className={
                              isRetro
                                ? "text-xs font-quicksand font-semibold text-ink/80 whitespace-pre-line leading-relaxed pl-6"
                                : "text-xs text-[#656B73] dark:text-[#8A9098] whitespace-pre-line leading-relaxed pl-6"
                            }
                          >
                            {field.description}
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* Standard Field Label */}
                        <div className="flex items-baseline justify-between gap-2">
                          <label
                            htmlFor={htmlId}
                            className={
                              isRetro
                                ? "text-xs font-quicksand font-black uppercase tracking-wider text-ink"
                                : "text-[13px] font-semibold text-[#1D2939] dark:text-[#EAECF0]"
                            }
                          >
                            {field.label}
                            {field.required && (
                              <span className={isRetro ? "text-retro-pink ml-1 font-black" : "text-rose-500 ml-1 font-bold"}>
                                *
                              </span>
                            )}
                          </label>
                          {field.required ? (
                            isRetro ? (
                              <span className="text-[10px] uppercase font-quicksand font-black text-retro-pink bg-retro-pink/15 px-2 py-0.5 rounded-full border border-retro-pink/30">
                                Required
                              </span>
                            ) : null
                          ) : (
                            <span
                              className={
                                isRetro
                                  ? "text-[10px] uppercase font-quicksand font-bold text-ink/50"
                                  : "text-[11px] font-medium text-[#98A2B3] dark:text-[#667085]"
                              }
                            >
                              Optional
                            </span>
                          )}
                        </div>

                        {/* Helper Description */}
                        {field.description && field.description.trim().length > 0 && (
                          <p
                            className={
                              isRetro
                                ? "text-xs font-quicksand font-semibold text-ink/65 leading-tight"
                                : "text-xs text-[#667085] dark:text-[#98A2B3] leading-snug"
                            }
                          >
                            {field.description}
                          </p>
                        )}

                        {/* Render Field Input based on Type */}
                        <div>
                          {field.type === "text" && (
                            <input
                              id={htmlId}
                              type="text"
                              placeholder={field.placeholder || "Enter text..."}
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "textarea" && (
                            <textarea
                              id={htmlId}
                              rows={3}
                              placeholder={field.placeholder || "Enter details..."}
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full rounded-xl border-2 border-ink bg-[#FFFDF7] p-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : `w-full rounded-xl border bg-white dark:bg-[#121417] p-3.5 text-sm text-[#17191C] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all focus:outline-none ${
                                      error
                                        ? "border-rose-500 ring-2 ring-rose-500/20"
                                        : "border-[#D0D5DD] dark:border-[#343A42] hover:border-[#98A2B3] dark:hover:border-[#4B5563] focus:border-[#17191C] dark:focus:border-[#F3F4F6] focus:ring-2 focus:ring-[#17191C]/10 dark:focus:ring-white/10"
                                    }`
                              }
                            />
                          )}

                          {field.type === "email" && (
                            <input
                              id={htmlId}
                              type="email"
                              placeholder={field.placeholder || "e.g., alex@college.edu"}
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "phone" && (
                            <input
                              id={htmlId}
                              type="tel"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={10}
                              placeholder={field.placeholder || "10-digit mobile number"}
                              value={(value as string) || ""}
                              onKeyDown={(e) => {
                                if (
                                  [
                                    "Backspace",
                                    "Delete",
                                    "Tab",
                                    "Escape",
                                    "Enter",
                                    "ArrowLeft",
                                    "ArrowRight",
                                    "Home",
                                    "End",
                                  ].includes(e.key) ||
                                  (e.ctrlKey || e.metaKey)
                                ) {
                                  return;
                                }
                                if (!/^\d$/.test(e.key)) {
                                  e.preventDefault();
                                }
                              }}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                                onChange(fieldId, digits);
                              }}
                              onPaste={(e) => {
                                e.preventDefault();
                                const pastedText = e.clipboardData.getData("text");
                                const digits = pastedText.replace(/\D/g, "").slice(0, 10);
                                onChange(fieldId, digits);
                              }}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "number" && (
                            <input
                              id={htmlId}
                              type="number"
                              min={field.validation?.min}
                              max={field.validation?.max}
                              placeholder={field.placeholder || "0"}
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "url" && (
                            <input
                              id={htmlId}
                              type="url"
                              placeholder={field.placeholder || "https://..."}
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "date" && (
                            <input
                              id={htmlId}
                              type="date"
                              value={(value as string) || ""}
                              onChange={(e) => onChange(fieldId, e.target.value)}
                              disabled={disabled}
                              className={
                                isRetro
                                  ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                      error ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                    }`
                                  : getDefaultInputClass(Boolean(error))
                              }
                            />
                          )}

                          {field.type === "select" && (
                            <div className="space-y-2">
                              <CustomSelect
                                options={
                                  field.options?.map((opt) => ({
                                    value: opt.value,
                                    label: opt.label,
                                    group: opt.group,
                                    description: opt.description,
                                  })) || []
                                }
                                value={(value as string) || ""}
                                placeholder={field.placeholder || `Select ${field.label.toLowerCase()}`}
                                searchPlaceholder={`Search ${field.label.toLowerCase()}...`}
                                onChange={(val) => {
                                  onChange(fieldId, val);
                                  if (String(val).toLowerCase() !== "other") {
                                    const customKey = `${fieldId}_custom`;
                                    if (values[customKey]) {
                                      onChange(customKey, "");
                                    }
                                  }
                                }}
                                variant={isRetro ? "retro" : "default"}
                                className={
                                  isRetro
                                    ? error ? "ring-2 ring-red-500 rounded-xl" : ""
                                    : error
                                    ? "border-red-500"
                                    : ""
                                }
                              />

                              {/* Dynamic Custom Department Input when 'Other' is selected */}
                              {String(value || "").toLowerCase() === "other" && (
                                <div className="pt-2">
                                  <div className="flex items-baseline justify-between mb-1">
                                    <label
                                      htmlFor={`${htmlId}-custom`}
                                      className={
                                        isRetro
                                          ? "text-xs font-quicksand font-black uppercase tracking-wider text-ink"
                                          : "text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3]"
                                      }
                                    >
                                      Specify Department Name
                                      <span className={isRetro ? "text-retro-pink ml-1 font-black" : "text-red-500 ml-1 font-bold"}>
                                        *
                                      </span>
                                    </label>
                                    <span
                                      className={
                                        isRetro
                                          ? "text-[10px] uppercase font-quicksand font-black text-retro-pink bg-retro-pink/15 px-2 py-0.5 rounded-full border border-retro-pink/30"
                                          : "text-[10px] uppercase font-bold text-red-500/80"
                                      }
                                    >
                                      Required
                                    </span>
                                  </div>
                                  <input
                                    id={`${htmlId}-custom`}
                                    type="text"
                                    placeholder="Enter your department name"
                                    value={(values[`${fieldId}_custom`] as string) || ""}
                                    onChange={(e) => onChange(`${fieldId}_custom`, e.target.value)}
                                    disabled={disabled}
                                    className={
                                      isRetro
                                        ? `retro-input w-full h-12 rounded-xl border-2 border-ink bg-[#FFFDF7] px-4 text-sm font-quicksand font-bold text-ink placeholder:text-ink/40 shadow-brutal-flat hover:bg-[#F8F4EA] focus:outline-none focus:ring-2 focus:ring-retro-pink focus:border-ink transition-all ${
                                            errors[`${fieldId}_custom`] ? "border-red-600 bg-red-50 ring-2 ring-red-500" : ""
                                          }`
                                        : getDefaultInputClass(Boolean(errors[`${fieldId}_custom`]))
                                    }
                                  />
                                  {errors[`${fieldId}_custom`] && (
                                    <p
                                      className={
                                        isRetro
                                          ? "mt-1.5 text-xs font-quicksand font-black text-red-700 bg-red-100/90 border border-red-400 rounded-lg px-3 py-1 inline-block"
                                          : "mt-1 text-[11px] font-medium text-red-600 dark:text-red-400"
                                      }
                                    >
                                      {errors[`${fieldId}_custom`]}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {field.type === "radio" && (
                            <div className="space-y-2.5 pt-1">
                              {(field.options || []).map((opt) => {
                                const isSelected = value === opt.value;
                                return (
                                  <label
                                    key={opt.value}
                                    className={
                                      isRetro
                                        ? `flex items-center gap-3.5 rounded-xl border-2 border-ink p-3.5 transition-all cursor-pointer select-none font-quicksand font-bold text-xs text-ink ${
                                            isSelected
                                              ? "bg-retro-yellow/40 shadow-brutal-flat"
                                              : "bg-cream-plus hover:bg-cream shadow-none"
                                          }`
                                        : `flex items-center gap-3 rounded-xl border p-3 transition-colors cursor-pointer select-none ${
                                            isSelected
                                              ? "border-[#25292F] dark:border-[#E8EAED] bg-white dark:bg-[#1B1E21] shadow-xs"
                                              : "border-[#E5E7EA] dark:border-[#30353A] bg-white/60 dark:bg-[#1B1E21]/60 hover:bg-white dark:hover:bg-[#1B1E21]"
                                          }`
                                    }
                                  >
                                    <input
                                      type="radio"
                                      name={htmlId}
                                      value={opt.value}
                                      checked={isSelected}
                                      onChange={() => onChange(fieldId, opt.value)}
                                      disabled={disabled}
                                      className={
                                        isRetro
                                          ? "h-4 w-4 accent-ink"
                                          : "h-4 w-4 accent-[#25292F] dark:accent-[#E8EAED]"
                                      }
                                    />
                                    <span
                                      className={
                                        isRetro
                                          ? "text-xs font-quicksand font-bold text-ink"
                                          : "text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3]"
                                      }
                                    >
                                      {opt.label}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}

                          {field.type === "checkbox" && (
                            <div className="space-y-2.5 pt-1">
                              {field.options && field.options.length > 0 ? (
                                field.options.map((opt) => {
                                  const currentArr = Array.isArray(value) ? value : [];
                                  const isChecked = currentArr.includes(opt.value);
                                  return (
                                    <label
                                      key={opt.value}
                                      className={
                                        isRetro
                                          ? `flex items-center gap-3.5 rounded-xl border-2 border-ink p-3.5 transition-all cursor-pointer select-none font-quicksand font-bold text-xs text-ink ${
                                              isChecked
                                                ? "bg-retro-yellow/40 shadow-brutal-flat"
                                                : "bg-cream-plus hover:bg-cream shadow-none"
                                            }`
                                          : `flex items-center gap-3 rounded-xl border p-3 transition-colors cursor-pointer select-none ${
                                              isChecked
                                                ? "border-[#25292F] dark:border-[#E8EAED] bg-white dark:bg-[#1B1E21] shadow-xs"
                                                : "border-[#E5E7EA] dark:border-[#30353A] bg-white/60 dark:bg-[#1B1E21]/60 hover:bg-white dark:hover:bg-[#1B1E21]"
                                            }`
                                      }
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={(e) => {
                                          if (e.target.checked) {
                                            onChange(fieldId, [...currentArr, opt.value]);
                                          } else {
                                            onChange(
                                              fieldId,
                                              currentArr.filter((v: unknown) => v !== opt.value)
                                            );
                                          }
                                        }}
                                        disabled={disabled}
                                        className={
                                          isRetro
                                            ? "h-4 w-4 rounded border-2 border-ink accent-ink"
                                            : "h-4 w-4 rounded border-[#E5E7EA] dark:border-[#30353A] accent-[#25292F] dark:accent-[#E8EAED]"
                                        }
                                      />
                                      <span
                                        className={
                                          isRetro
                                            ? "text-xs font-quicksand font-bold text-ink"
                                            : "text-xs font-semibold text-[#17191C] dark:text-[#F1F2F3]"
                                        }
                                      >
                                        {opt.label}
                                      </span>
                                    </label>
                                  );
                                })
                              ) : (
                                <label
                                  className={
                                    isRetro
                                      ? "flex items-center gap-3.5 rounded-xl border-2 border-ink bg-cream-plus p-3.5 cursor-pointer select-none shadow-brutal-flat"
                                      : "flex items-center gap-3 rounded-xl border border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] p-3 cursor-pointer select-none"
                                  }
                                >
                                  <input
                                    type="checkbox"
                                    checked={Boolean(value)}
                                    onChange={(e) => onChange(fieldId, e.target.checked)}
                                    disabled={disabled}
                                    className={
                                      isRetro
                                        ? "h-4 w-4 rounded border-2 border-ink accent-ink"
                                        : "h-4 w-4 rounded border-[#E5E7EA] dark:border-[#30353A] accent-[#25292F] dark:accent-[#E8EAED]"
                                    }
                                  />
                                  <span
                                    className={
                                      isRetro
                                        ? "text-xs font-quicksand font-bold text-ink"
                                        : "text-xs font-medium text-[#17191C] dark:text-[#F1F2F3]"
                                    }
                                  >
                                    {field.placeholder || "I agree to the above condition"}
                                  </span>
                                </label>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Error Message */}
                        {error && (
                          <p
                            className={
                              isRetro
                                ? "text-xs font-quicksand font-black text-red-700 bg-red-100/90 border border-red-400 rounded-lg px-3 py-1 inline-block"
                                : "text-[11px] font-medium text-red-600 dark:text-red-400"
                            }
                          >
                            {error}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
