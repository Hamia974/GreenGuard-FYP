"use client";

import { useMemo, useState } from "react";

import { AppNav } from "./app-nav";
import { PageIntroHost, PageToolsSlot } from "./page-tools";

interface AppShellProps {
  children: React.ReactNode;
  className?: string;
  mainClassName?: string;
  theme?: string;
}

/** The signed-in frame: navigation rail, top bar and the page itself. */
export function AppShell({ children, className, mainClassName, theme }: AppShellProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const host = useMemo(() => ({ setSlot, setTitle }), []);
  return (
    <PageIntroHost.Provider value={host}>
      <PageToolsSlot.Provider value={slot}>
        <div className={className} data-gg-theme={theme}>
          <AppNav pageTitle={title} />
          <main className={mainClassName}>{children}</main>
        </div>
      </PageToolsSlot.Provider>
    </PageIntroHost.Provider>
  );
}
