import { verifyAdminSession } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { redirect } from "next/navigation";
import { AuthProvider } from "@/lib/auth/auth-context";
import { SketchRepository } from "@/lib/supabase/repository";
import { AdminLayoutClient } from "./admin-layout-client";
import type { SidebarActiveEvent } from "@/components/layout/sidebar";
import type { OperationalAlertItem } from "@/components/layout/topbar";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionResult = await verifyAdminSession();

  // If unauthenticated (in either production or preview mode without active session), redirect to secret gateway
  if (!sessionResult.isAuthenticated) {
    if (sessionResult.error === "BACKEND_UNAVAILABLE") {
      redirect("/ops/gateway?error=backend_unavailable");
    }
    redirect("/ops/gateway");
  }

  // If authenticated in Supabase but lacks admin_profiles entry in database
  if (!sessionResult.isAdmin) {
    if (sessionResult.error === "BACKEND_UNAVAILABLE") {
      redirect("/ops/gateway?error=backend_unavailable");
    }
    redirect("/ops/gateway?error=not_an_admin");
  }

  const isPreview = SketchRepository.isPreview();
  const userRole = sessionResult.user?.role;
  const includeDraftAndArchived = hasPermission(userRole, "events:edit");
  let eventCount: number | null = null;
  let activeEvent: SidebarActiveEvent | null = null;
  const operationalAlerts: OperationalAlertItem[] = [];
  let alertsError = false;

  try {
    const rawEvents = await SketchRepository.listEvents();
    const events = includeDraftAndArchived
      ? rawEvents
      : rawEvents.filter((e) => e.lifecycle !== "draft" && e.lifecycle !== "archived");
    eventCount = events.length;

    const highlighted =
      events.find((e) => e.lifecycle === "live") ||
      events.find((e) => e.lifecycle === "published" && e.registrationState === "open") ||
      events.find((e) => e.lifecycle === "published") ||
      null;

    if (highlighted) {
      activeEvent = {
        id: highlighted.id,
        title: highlighted.title,
        lifecycle: highlighted.lifecycle,
      };
    }

    for (const ev of events) {
      if ((ev.lifecycle === "published" || ev.lifecycle === "live") && ev.capacity > 0) {
        const ratio = ev.registeredCount / ev.capacity;
        if (ratio >= 1) {
          operationalAlerts.push({
            id: `cap-full-${ev.id}`,
            title: "Capacity Reached (100%)",
            description: `${ev.title} has reached all ${ev.capacity} seats.`,
            href: `/events/${ev.id}`,
            severity: "warning",
          });
        } else if (ratio >= 0.85) {
          const pct = Math.round(ratio * 100);
          const remaining = Math.max(0, ev.capacity - ev.registeredCount);
          operationalAlerts.push({
            id: `cap-near-${ev.id}`,
            title: `Capacity Notice (${pct}%)`,
            description: `${ev.title} has ${remaining} seat${remaining === 1 ? "" : "s"} remaining.`,
            href: `/events/${ev.id}`,
            severity: "info",
          });
        }
      }
    }

    if (hasPermission(userRole, "communications:view")) {
      const comms = await SketchRepository.listOutboxJobs();
      const failedCount = comms.filter((job) => job.status === "failed").length;
      if (failedCount > 0) {
        operationalAlerts.push({
          id: "comms-failed",
          title: `${failedCount} Failed Dispatch${failedCount === 1 ? "" : "es"}`,
          description: "Review communications outbox to retry failed email deliveries.",
          href: "/communications",
          severity: "danger",
        });
      }
    }
  } catch (err) {
    console.warn("[AdminLayout] Failed to load sidebar/topbar operational data:", err);
    eventCount = null;
    alertsError = true;
  }

  return (
    <AuthProvider initialUser={sessionResult.user}>
      <AdminLayoutClient
        user={sessionResult.user}
        eventCount={eventCount}
        activeEvent={activeEvent}
        operationalAlerts={operationalAlerts}
        alertsError={alertsError}
        isPreview={isPreview}
      >
        {children}
      </AdminLayoutClient>
    </AuthProvider>
  );
}
