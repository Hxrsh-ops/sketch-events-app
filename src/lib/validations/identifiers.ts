import { z } from "zod";

/**
 * Matches any valid 8-4-4-4-12 PostgreSQL UUID (including RFC 4122 UUIDs and
 * deterministic seeded UUIDs such as 77777777-7777-7777-7777-777777770001).
 */
export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NIL_UUID = "00000000-0000-0000-0000-000000000000";

/**
 * Canonical identifier validator for PostgreSQL UUIDs.
 * Rejects non-strings, whitespace-padded or malformed strings, non-hex characters,
 * and the all-zero nil UUID while accepting RFC 4122 and deterministic seeded UUIDs.
 */
export function isValidUuid(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!UUID_PATTERN.test(trimmed)) return false;
  return trimmed.toLowerCase() !== NIL_UUID;
}

/**
 * Canonical Zod schema helper for UUID string fields.
 */
export function uuidString(message: string = "Invalid UUID format") {
  return z
    .string()
    .trim()
    .refine((val) => isValidUuid(val), { message });
}

/**
 * Matches public registration codes like REG-2026-8812 or REG-2026-8812-M1.
 */
export const PUBLIC_REGISTRATION_ID_PATTERN = /^REG-[A-Z0-9]+(?:-[A-Z0-9]+)+$/i;

export function isValidPublicRegistrationId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length <= 64 && PUBLIC_REGISTRATION_ID_PATTERN.test(trimmed);
}
