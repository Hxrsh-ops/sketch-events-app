import { z } from "zod";

/**
 * Standard Result Type for Server Actions
 */
export type ActionResult<T = unknown> =
  | { success: true; data: T; message?: string }
  | { success: false; error: string; message: string; details?: Record<string, string[]> };

const flexibleIsoDate = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: `${label} must be a valid date/time`,
    })
    .transform((val) => new Date(val).toISOString());

const safeHeroUrlSchema = z
  .string()
  .trim()
  .max(500, "URL is too long")
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith("/") && !val.startsWith("//")) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "URL must be an http(s) URL or relative path starting with /" }
  );

const EventSponsorItemSchema = z
  .object({
    name: z.string().trim().max(120).optional().default(""),
    tier: z.string().trim().max(60).optional(),
    logoUrl: safeHeroUrlSchema.optional().or(z.literal("")),
    website: safeHeroUrlSchema.optional().or(z.literal("")),
  })
  .strict();

const EventPerkItemSchema = z
  .object({
    title: z.string().trim().max(120).optional().default(""),
    description: z.string().trim().max(280).optional(),
    badge: z.string().trim().max(60).optional(),
  })
  .strict();

export const HeroCardConfigSchema = z
  .object({
    themeVariant: z
      .enum(["editorial", "retro_flowfest", "petal_pop_memphis"])
      .optional(),
    kicker: z.string().trim().max(80).optional(),
    bubbleText: z.string().trim().max(120).optional(),
    buttonText: z.string().trim().max(60).optional(),
    photoBadge: z.string().trim().max(80).optional(),
    photoCaption: z.string().trim().max(160).optional(),
    polaroidUrl: safeHeroUrlSchema.optional().or(z.literal("")),
    bgColor: z.string().trim().max(64).optional(),
    bgImageUrl: safeHeroUrlSchema.optional().or(z.literal("")),
    showMascot: z.boolean().optional(),
    customBadges: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
    theme: z.string().trim().max(64).optional(),
    accentColor: z.string().trim().max(64).optional(),
    sponsors: z.array(EventSponsorItemSchema).max(20).optional(),
    perks: z.array(EventPerkItemSchema).max(20).optional(),
  })
  .strict();

export const CreateEventRoundSchema = z.object({
  name: z.string().trim().min(1, "Stage name is required").max(120, "Stage name cannot exceed 120 characters"),
  venue: z.string().trim().max(160).optional(),
  advancementCriteria: z.string().trim().max(240).optional(),
  order: z.number().int().positive().optional(),
  status: z.enum(["upcoming", "in_progress", "completed"]).default("upcoming"),
});

const safeEventMediaUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith("/") && !val.startsWith("//")) return true;
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Image URL must be an http(s) URL, relative / path, or valid image data URI" }
  );

export const CreateEventSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(120, "Title cannot exceed 120 characters"),
    slug: z.string().trim().max(100).optional(),
    category: z.string().trim().min(1, "Category is required"),
    shortDescription: z.string().trim().max(280, "Short description cannot exceed 280 characters").optional().nullable(),
    description: z.string().trim().optional().nullable(),
    posterUrl: safeEventMediaUrlSchema.optional().nullable().or(z.literal("")),
    heroImage: safeEventMediaUrlSchema.optional().nullable().or(z.literal("")),
    heroImageFocalPoint: z.string().optional().nullable(),
    directoryImage: safeEventMediaUrlSchema.optional().nullable().or(z.literal("")),
    directoryImageFocalPoint: z.string().optional().nullable(),
    startDate: flexibleIsoDate("Start date"),
    endDate: flexibleIsoDate("End date"),
    venue: z.string().trim().min(2, "Venue is required and must be at least 2 characters"),
    venueMode: z.enum(["in-person", "online", "hybrid"]),
    capacity: z.number().int().positive("Capacity must be a positive integer"),
    lifecycle: z.enum(["draft", "published", "live", "completed", "archived"]).default("draft"),
    registrationState: z.enum(["upcoming", "open", "closed", "full"]).default("upcoming"),
    hasTeams: z.boolean().default(false),
    minTeamSize: z.number().int().positive().optional().nullable(),
    maxTeamSize: z.number().int().positive().optional().nullable(),
    hasRounds: z.boolean().default(false),
    rounds: z.array(CreateEventRoundSchema).max(20).optional(),
    featured: z.boolean().default(false),
    contactEmail: z.string().email("Contact email must be valid").optional().nullable().or(z.literal("")),
    contactPhone: z.string().optional().nullable(),
    communityLink: z.string().optional().nullable().or(z.literal("")),
    heroCardConfig: HeroCardConfigSchema.optional().nullable(),
    registrationForm: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (data) => new Date(data.endDate) > new Date(data.startDate),
    {
      message: "Event end date must occur after start date",
      path: ["endDate"],
    }
  )
  .refine(
    (data) => {
      if (data.hasTeams) {
        const min = data.minTeamSize ?? 1;
        const max = data.maxTeamSize ?? 1;
        return max >= min;
      }
      return true;
    },
    {
      message: "Maximum team size cannot be less than minimum team size",
      path: ["maxTeamSize"],
    }
  )
  .refine(
    (data) => {
      if (data.hasRounds && data.rounds !== undefined) {
        return data.rounds.length > 0;
      }
      return true;
    },
    {
      message: "At least one round or stage must be configured when multi-round evaluation is enabled",
      path: ["rounds"],
    }
  );

export const UpdateEventSchema = z
  .object({
    id: z.string().min(1, "Invalid event ID"),
    title: z.string().trim().min(2).max(120).optional(),
    slug: z.string().trim().max(100).optional(),
    category: z.string().trim().min(1).optional(),
    shortDescription: z.string().trim().max(280, "Short description cannot exceed 280 characters").optional().nullable(),
    description: z.string().trim().optional().nullable(),
    posterUrl: z.string().optional().nullable().or(z.literal("")),
    heroImage: z.string().optional().nullable().or(z.literal("")),
    heroImageFocalPoint: z.string().optional().nullable(),
    directoryImage: z.string().optional().nullable().or(z.literal("")),
    directoryImageFocalPoint: z.string().optional().nullable(),
    startDate: flexibleIsoDate("Start date").optional(),
    endDate: flexibleIsoDate("End date").optional(),
    venue: z.string().trim().min(2, "Venue must be at least 2 characters").optional(),
    venueMode: z.enum(["in-person", "online", "hybrid"]).optional(),
    capacity: z.number().int().positive("Capacity must be a positive integer").optional(),
    registrationState: z.enum(["upcoming", "open", "closed", "full"]).optional(),
    hasTeams: z.boolean().optional(),
    minTeamSize: z.number().int().positive().optional().nullable(),
    maxTeamSize: z.number().int().positive().optional().nullable(),
    hasRounds: z.boolean().optional(),
    featured: z.boolean().optional(),
    contactEmail: z.string().email("Contact email must be valid").optional().nullable().or(z.literal("")),
    contactPhone: z.string().optional().nullable(),
    communityLink: z.string().url().optional().nullable().or(z.literal("")),
    heroCardConfig: HeroCardConfigSchema.optional().nullable(),
    registrationForm: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate) > new Date(data.startDate);
      }
      return true;
    },
    {
      message: "Event end date must occur after start date",
      path: ["endDate"],
    }
  )
  .refine(
    (data) => {
      if (data.hasTeams && data.minTeamSize && data.maxTeamSize) {
        return data.maxTeamSize >= data.minTeamSize;
      }
      return true;
    },
    {
      message: "Maximum team size cannot be less than minimum team size",
      path: ["maxTeamSize"],
    }
  );

export const SetLifecycleSchema = z.object({
  id: z.string().min(1, "Invalid event ID"),
  lifecycle: z.enum(["draft", "published", "live", "completed", "archived"]),
});
