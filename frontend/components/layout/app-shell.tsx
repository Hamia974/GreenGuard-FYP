"use client";

import { useState } from "react";

import { AppNav } from "./app-nav";
import { PageToolsSlot } from "./page-tools";

interface AppShellProps {
  children: React.ReactNode;
  className?: string;
  mainClassName?: string;
  theme?: string;
}

/** The signed-in frame: navigation rail, page header and the page itself. */
export function AppShell({ children, className, mainClassName, theme }: AppShellProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <PageToolsSlot.Provider value={slot}>
      <div className={className} data-gg-theme={theme}>
        <AppNav toolsSlotRef={setSlot} />
        <main className={mainClassName}>{children}</main>
      </div>
    </PageToolsSlot.Provider>
  );
}
