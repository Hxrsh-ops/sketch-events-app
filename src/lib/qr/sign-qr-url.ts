import crypto from "crypto";
import { getAppEnv } from "@/lib/env";

function getQrSigningSecret(): string {
  return (
    process.env.QR_TOKEN_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.CRON_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "sketch-qr-url-dev-signing-key-32chars"
  );
}

export function signQrPayload(data: string): string {
  return crypto
    .createHmac("sha256", getQrSigningSecret())
    .update(data)
    .digest("hex")
    .slice(0, 24);
}

export function verifyQrSignature(data: string, sig: string): boolean {
  if (!data || !sig || sig.length !== 24) return false;
  const expected = signQrPayload(data);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(sig, "utf8"));
  } catch {
    return false;
  }
}

/**
 * Builds a public, HMAC-signed HTTPS URL to /api/qr that Gmail, Outlook, and Apple Mail
 * can fetch and render natively as a crisp PNG without data: URI or Brevo CID issues.
 */
export function buildSignedQrUrl(data: string, baseUrl?: string): string {
  const cleanData = data.trim();
  const origin = (baseUrl || getAppEnv().appUrl).replace(/\/+$/, "");
  const sig = signQrPayload(cleanData);
  const params = new URLSearchParams({ d: cleanData, s: sig });
  return `${origin}/api/qr?${params.toString()}`;
}
