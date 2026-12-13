import { ProtectedRoute } from "@/components/layout/protected-route";
import { AppShell } from "@/components/layout/app-shell";

export default function AppRouteLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell className="min-h-screen bg-background ps-[var(--app-rail-w,0px)] max-[900px]:pb-[calc(72px+env(safe-area-inset-bottom))]">
        {children}
      </AppShell>
    </ProtectedRoute>
  );
}
