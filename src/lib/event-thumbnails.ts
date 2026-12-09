export interface EventCoverPreset {
  id: string;
  label: string;
  url: string;
}

/**
 * All 14 high-resolution Memphis event cover presets stored in public/images/events/.
 */
export const MEMPHIS_COVER_PRESETS: EventCoverPreset[] = [
  { id: "demo-1", label: "Sunburst Studio", url: "/images/events/event-demo-1.jpg" },
  { id: "demo-2", label: "Cobalt Summit", url: "/images/events/event-demo-2.jpg" },
  { id: "sketch", label: "Sketch Flagship", url: "/images/events/event-sketch.jpg" },
  { id: "qa-solo-ui", label: "Coral UI Sprint", url: "/images/events/event-qa-solo-ui.jpg" },
  { id: "launch-qa-solo", label: "Mint Launch Lab", url: "/images/events/event-launch-qa-solo.jpg" },
  { id: "launch-qa-team", label: "Team Hack Arena", url: "/images/events/event-launch-qa-team.jpg" },
  { id: "cover-07", label: "Memphis Grid 07", url: "/images/events/event-cover-07.jpg" },
  { id: "cover-08", label: "Memphis Pop 08", url: "/images/events/event-cover-08.jpg" },
  { id: "cover-09", label: "Bauhaus Wave 09", url: "/images/events/event-cover-09.jpg" },
  { id: "cover-10", label: "Studio Sparks 10", url: "/images/events/event-cover-10.jpg" },
  { id: "cover-11", label: "Pixel Arch 11", url: "/images/events/event-cover-11.jpg" },
  { id: "cover-12", label: "Campus Jam 12", url: "/images/events/event-cover-12.jpg" },
  { id: "cover-13", label: "Creator Deck 13", url: "/images/events/event-cover-13.jpg" },
  { id: "cover-14", label: "Design Expo 14", url: "/images/events/event-cover-14.jpg" },
];

export const MEMPHIS_FALLBACK_THUMBNAILS: string[] = MEMPHIS_COVER_PRESETS.map((p) => p.url);

/**
 * Iconic cover mappings for the 6 canonical demo event titles when no custom artwork is assigned.
 */
const CANONICAL_DEMO_THUMBNAILS: Record<string, string> = {
  "demo event": "/images/events/event-demo-1.jpg",
  "demo 2": "/images/events/event-demo-2.jpg",
  "sketch": "/images/events/event-sketch.jpg",
  "qa solo ui workshop 2026": "/images/events/event-qa-solo-ui.jpg",
  "launch qa solo 2026": "/images/events/event-launch-qa-solo.jpg",
  "launch qa team hack 2026": "/images/events/event-launch-qa-team.jpg",
};

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Normalizes pasted image URLs:
 * - Trims whitespace
 * - Automatically extracts & decodes direct `imgurl` from Google Images wrapper URLs (`google.com/imgres?...`)
 * - Automatically extracts & decodes `mediaurl` from Bing Images wrapper URLs
 * - Preserves local `/images/...`, `/assets/...`, `data:image/...`, and `http(s)://...` URLs
 */
export function normalizeImageUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  let candidate = raw.trim();
  if (!candidate) return "";

  // Allow local relative paths and inline data URLs directly
  if (candidate.startsWith("/") || candidate.startsWith("data:image/")) {
    return candidate;
  }

  // Attempt to unwrap Google Images or Bing Images search wrapper URLs
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    if (host.includes("google.") && pathname.includes("/imgres")) {
      const extracted = parsed.searchParams.get("imgurl");
      if (extracted) {
        candidate = safeDecodeURIComponent(extracted.trim());
      }
    } else if (host.includes("bing.") && parsed.searchParams.has("mediaurl")) {
      const extracted = parsed.searchParams.get("mediaurl");
      if (extracted) {
        candidate = safeDecodeURIComponent(extracted.trim());
      }
    }
  } catch {
    // Not a full absolute URL; return trimmed string as-is
  }

  return candidate.trim();
}

/**
 * Returns true if the URL is a usable image source (non-empty and not an unresolved Google/Bing wrapper).
 */
export function isUsableImageUrl(raw?: string | null): boolean {
  const normalized = normalizeImageUrl(raw);
  if (!normalized) return false;
  if (normalized === "/sketch-logo.png") return false;

  const lower = normalized.toLowerCase();
  if (lower.includes("google.") && lower.includes("/imgres")) return false;
  if (lower.includes("bing.") && lower.includes("/images/search")) return false;

  return (
    normalized.startsWith("/") ||
    normalized.startsWith("data:image/") ||
    normalized.startsWith("http://") ||
    normalized.startsWith("https://")
  );
}

/**
 * Deterministic string hash (FNV-1a 32-bit) for stable cover assignment.
 */
function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface EventThumbnailSource {
  id?: string | null;
  slug?: string | null;
  title?: string | null;
  directoryImage?: string | null;
  posterUrl?: string | null;
  heroImage?: string | null;
}

/**
 * Resolves the display thumbnail for an event card:
 * 1. If the event has a real user-assigned custom `directoryImage` / `posterUrl` / `heroImage`
 *    (non-empty and not a broken Google wrapper), ALWAYS return that normalized image.
 * 2. Otherwise, map the 6 canonical demo titles to their iconic covers.
 * 3. Otherwise, deterministically hash `event.id || event.slug || event.title` into the
 *    14-cover `MEMPHIS_FALLBACK_THUMBNAILS` pool.
 */
export function resolveEventThumbnail(event: EventThumbnailSource): string {
  const candidates = [event.directoryImage, event.posterUrl, event.heroImage];
  for (const raw of candidates) {
    const normalized = normalizeImageUrl(raw);
    if (isUsableImageUrl(normalized)) {
      return normalized;
    }
  }

  const titleKey = (event.title || "").trim().toLowerCase();
  if (titleKey && CANONICAL_DEMO_THUMBNAILS[titleKey]) {
    return CANONICAL_DEMO_THUMBNAILS[titleKey];
  }

  const seed = (event.id || event.slug || event.title || "sketch-event").trim();
  const idx = hashString(seed) % MEMPHIS_FALLBACK_THUMBNAILS.length;
  return MEMPHIS_FALLBACK_THUMBNAILS[idx];
}

/**
 * Resolves the hero banner image for an event detail / public hero:
 * Prefers `heroImage` -> `directoryImage` -> `posterUrl` -> deterministic Memphis fallback.
 */
export function resolveEventHeroImage(event: EventThumbnailSource): string {
  const candidates = [event.heroImage, event.directoryImage, event.posterUrl];
  for (const raw of candidates) {
    const normalized = normalizeImageUrl(raw);
    if (isUsableImageUrl(normalized)) {
      return normalized;
    }
  }
  return resolveEventThumbnail(event);
}
