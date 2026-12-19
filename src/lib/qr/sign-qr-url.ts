import crypto from "crypto";
import { getAppEnv } from "@/lib/env";

function getQrSigningSecret(): string {
  const configured =
    process.env.QR_TOKEN_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (configured) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "QR_TOKEN_SECRET (or SESSION_SECRET) must be configured in production."
    );
  }
  return "sketch-qr-url-dev-signing-key-32chars";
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
