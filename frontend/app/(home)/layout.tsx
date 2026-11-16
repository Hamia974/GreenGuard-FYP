import { IBM_Plex_Mono } from "next/font/google";

import { ProtectedRoute } from "@/components/layout/protected-route";
import { AppShell } from "@/components/layout/app-shell";
import styles from "@/features/dashboard/home.module.css";

// The design system's `data` face for labels and readings; only this route uses it.
const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
});


/** Home shell: navigation rail, page header, then the page. */
export default function HomeRouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      <AppShell
        className={`${styles.shell} ${ibmPlexMono.variable}`}
        mainClassName={styles.content}
        theme="field"
      >
        {children}
      </AppShell>
    </ProtectedRoute>
  );
}
