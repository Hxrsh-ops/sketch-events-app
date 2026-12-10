import { NextResponse } from "next/server";
import { readdir } from "fs/promises";
import path from "path";
import { verifyAdminSession } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env.server";

export const runtime = "nodejs";

function isNonPlaceholderKey(val?: string): boolean {
  if (!val) return false;
  const lower = val.trim().toLowerCase();
  if (!lower) return false;
  return (
    !lower.includes("your_") &&
    !lower.includes("your-") &&
    !lower.includes("placeholder") &&
    !lower.includes("example")
  );
}

/**
 * GET /api/settings/status
 *
 * Returns non-secret server configuration telemetry (provider adapter status and real SQL migrations)
 * strictly for authenticated Master Administrators. Never returns API keys or credentials.
 */
export async function GET() {
  const session = await verifyAdminSession();
  if (!session.isAuthenticated || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "master_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const serverEnv = getServerEnv();
  const activeProvider = (serverEnv.emailProvider || "resend").toLowerCase();
  const resendConfigured = isNonPlaceholderKey(serverEnv.resendApiKey);
  const brevoConfigured = isNonPlaceholderKey(serverEnv.brevoApiKey);
  const mailpitConfigured = Boolean(serverEnv.mailpitUrl);

  const activeProviderConfigured =
    activeProvider === "brevo"
      ? brevoConfigured
      : activeProvider === "resend"
        ? resendConfigured
        : activeProvider === "mailpit" || activeProvider === "local"
          ? mailpitConfigured
          : activeProvider === "test"
            ? serverEnv.mode === "preview"
            : false;

  let migrationFiles: string[] = [];
  try {
    const migrationsDir = path.join(process.cwd(), "supabase", "migrations");
    const entries = await readdir(migrationsDir);
    migrationFiles = entries
      .filter((f) => /^\d+.*\.sql$/i.test(f))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    migrationFiles = [];
  }

  const firstPrefix = migrationFiles[0]?.match(/^(\d+)/)?.[1];
  const lastPrefix = migrationFiles[migrationFiles.length - 1]?.match(/^(\d+)/)?.[1];
  const migrationRange =
    firstPrefix && lastPrefix
      ? `${firstPrefix}–${lastPrefix}`
      : null;

  return NextResponse.json({
    mode: serverEnv.mode,
    email: {
      activeProvider,
      activeProviderConfigured,
      resendConfigured,
      brevoConfigured,
      mailpitConfigured,
    },
    migrations: {
      count: migrationFiles.length,
      range: migrationRange,
    },
  });
}
