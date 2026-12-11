import crypto from "crypto";
import { AdminRole, AdminUser } from "@/types";

const VALID_ADMIN_ROLES: ReadonlySet<AdminRole> = new Set([
  "master_admin",
  "event_manager",
  "attendance_staff",
  "analyst",
]);

// Maximum failed login attempts allowed before temporary lockout
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface RateLimitRecord {
  attempts: number;
  firstAttemptAt: number;
  lockedUntil?: number;
}

const loginAttempts = new Map<string, RateLimitRecord>();

const PLACEHOLDER_SECRET_FRAGMENTS = [
  "your-session-secret",
  "your_session_secret",
  "your-cron-secret",
  "your_cron_secret",
  "sketch-dev-hmac",
  "placeholder",
  "changeme",
  "example",
];

export function validateSessionSecret(
  rawSecret?: string | null
): { valid: true; secret: string } | { valid: false; reason: string } {
  if (!rawSecret || typeof rawSecret !== "string") {
    return { valid: false, reason: "MISSING_SECRET" };
  }
  const secret = rawSecret.trim();
  if (secret.length < 32) {
    return { valid: false, reason: "SECRET_TOO_SHORT" };
  }
  const lower = secret.toLowerCase();
  if (PLACEHOLDER_SECRET_FRAGMENTS.some((frag) => lower.includes(frag))) {
    return { valid: false, reason: "PLACEHOLDER_SECRET" };
  }
  if (new Set(secret).size < 6) {
    return { valid: false, reason: "LOW_ENTROPY_SECRET" };
  }
  return { valid: true, secret };
}

/**
 * Returns the validated SESSION_SECRET for local preview session tokens, or null if absent/invalid.
 * Never falls back to CRON_SECRET or hardcoded development secrets.
 */
export function getValidatedSessionSigningSecret(): string | null {
  const validation = validateSessionSecret(process.env.SESSION_SECRET);
  return validation.valid ? validation.secret : null;
}

export function isSessionSecretConfigured(): boolean {
  return getValidatedSessionSigningSecret() !== null;
}

/**
 * Checks if temporary admin authentication is allowed in current environment.
 * Permanently disabled for production security.
 */
export function isTemporaryAdminEnabled(): boolean {
  return false;
}

/**
 * Resolves configured temporary administrator username.
 * Defaults have been eliminated.
 */
export function getTemporaryAdminUsername(): string {
  return process.env.TEMPORARY_ADMIN_USERNAME?.trim() || "";
}

/**
 * Resolves configured temporary administrator password.
 * Defaults have been eliminated.
 */
function getTemporaryAdminPassword(): string {
  return process.env.TEMPORARY_ADMIN_PASSWORD || "";
}

/**
 * Checks rate limiting for candidate identifier or IP.
 */
export function checkLoginRateLimit(key: string): { isLimited: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (!record) {
    return { isLimited: false };
  }

  // Check if active lockout exists
  if (record.lockedUntil && now < record.lockedUntil) {
    const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return { isLimited: true, retryAfterSeconds };
  }

  // Clean expired window
  if (now - record.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    loginAttempts.delete(key);
    return { isLimited: false };
  }

  return { isLimited: false };
}

/**
 * Records a failed login attempt and applies lockout if threshold exceeded.
 */
export function recordFailedLogin(key: string): void {
  const now = Date.now();
  const record = loginAttempts.get(key) || { attempts: 0, firstAttemptAt: now };

  // Reset if window has elapsed
  if (now - record.firstAttemptAt > LOCKOUT_WINDOW_MS) {
    record.attempts = 1;
    record.firstAttemptAt = now;
    record.lockedUntil = undefined;
  } else {
    record.attempts += 1;
  }

  if (record.attempts >= MAX_FAILED_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_WINDOW_MS;
  }

  loginAttempts.set(key, record);
}

/**
 * Clears rate limit record upon successful authentication.
 */
export function clearRateLimit(key: string): void {
  loginAttempts.delete(key);
}

/**
 * Resets all rate limit records (for testing).
 */
export function resetRateLimits(): void {
  loginAttempts.clear();
}


export interface TempAdminAuthResult {
  success: boolean;
  user?: AdminUser;
  error?: "DISABLED" | "RATE_LIMITED" | "INVALID_CREDENTIALS";
  message?: string;
  retryAfterSeconds?: number;
}

/**
 * Validates credentials against temporary development administrator configuration.
 *
 * Enforces:
 * - Immediate rejection in production mode (no bypass possible).
 * - Case-insensitive username normalization.
 * - Constant-time cryptographic comparison (no timing side-channel).
 * - Generic error messages (no enumeration of valid usernames).
 * - Memory rate limiting against brute-force attempts.
 */
export function validateTemporaryAdminCredentials(
  _identifier: string,
  _password: string,
  _clientKey: string = "default"
): TempAdminAuthResult {
  return {
    success: false,
    error: "DISABLED",
    message: "Temporary administrator authentication has been permanently disabled.",
  };
}

/**
 * Creates a cryptographically signed session token for preview/dev mode.
 * Format: base64(payload).hmacSignature
 */
export function createSignedSessionToken(user: AdminUser, ttlSeconds: number = 8 * 3600): string {
  const secret = getValidatedSessionSigningSecret();
  if (!secret) {
    throw new Error(
      "SESSION_SECRET must be configured with a strong random secret (at least 32 characters)."
    );
  }
  const payload = {
    ...user,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };

  const serialized = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(serialized).digest("base64url");

  return `${serialized}.${signature}`;
}

/**
 * Verifies and parses a signed session token.
 * Returns null if signature is invalid, token is malformed, or expired.
 */
export function verifySignedSessionToken(token: string): (AdminUser & { exp: number }) | null {
  if (!token || typeof token !== "string") return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [serialized, signature] = parts;
  if (!serialized || !signature) return null;
  const secret = getValidatedSessionSigningSecret();
  if (!secret) {
    return null;
  }

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(serialized)
    .digest("base64url");

  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
    return null;
  }

  try {
    const jsonStr = Buffer.from(serialized, "base64url").toString("utf8");
    const parsed = JSON.parse(jsonStr);

    if (!parsed || typeof parsed !== "object") {
      return null;
    }

    // Require valid numeric expiration and fail closed on expired tokens
    if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || Date.now() / 1000 >= parsed.exp) {
      return null;
    }

    // Validate required identity and role claims
    if (
      typeof parsed.id !== "string" ||
      !parsed.id.trim() ||
      typeof parsed.email !== "string" ||
      !parsed.email.trim() ||
      typeof parsed.name !== "string" ||
      !VALID_ADMIN_ROLES.has(parsed.role)
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
