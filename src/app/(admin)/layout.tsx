import { verifyAdminSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { AuthProvider } from "@/lib/auth/auth-context";
import { SketchRepository } from "@/lib/supabase/repository";
import { AdminLayoutClient } from "./admin-layout-client";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sessionResult, eventCount] = await Promise.all([
    verifyAdminSession(),
    SketchRepository.getEventCount().catch((err) => {
      console.warn("[AdminLayout] Failed to load event count for sidebar badge:", err);
      return null;
    }),
  ]);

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

  return (
    <AuthProvider initialUser={sessionResult.user}>
      <AdminLayoutClient
        user={sessionResult.user}
        eventCount={eventCount}
        isPreview={isPreview}
      >
        {children}
      </AdminLayoutClient>
    </AuthProvider>
  );
}
