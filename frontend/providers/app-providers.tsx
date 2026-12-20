"use client";

import { PageDust } from "@/components/layout/page-dust";
import { ActiveFarmProvider } from "@/providers/active-farm-provider";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    // Appearance (Profile): dark Night Glass unless the farmer picks Light or
    // Same as phone. Read by html[data-appearance] rules in globals.css.
    <ThemeProvider
      attribute="data-appearance"
      defaultTheme="dark"
      enableSystem
      enableColorScheme={false}
      storageKey="gg-appearance"
      disableTransitionOnChange
    >
      <QueryProvider>
        <AuthProvider>
          <ActiveFarmProvider>
            {children}
            <PageDust />
          </ActiveFarmProvider>
        </AuthProvider>
      </QueryProvider>
    </ThemeProvider>
  );
}
