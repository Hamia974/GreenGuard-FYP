"use client";

import { createContext, useContext } from "react";
import { createPortal } from "react-dom";

/** The spot beside the page's title (PageIntro) where a page can add its own controls. */
export const PageToolsSlot = createContext<HTMLElement | null>(null);

/** Lets the page's PageIntro hand the shell its tools spot and its name (shown in the top bar). */
export const PageIntroHost = createContext<{
  setSlot: (element: HTMLElement | null) => void;
  setTitle: (title: string | null) => void;
}>({ setSlot: () => {}, setTitle: () => {} });

/**
 * Puts a page's own controls (for example "Check again") beside the page's
 * title. `hideFarm` hides the farm picker in the top bar while the page
 * shows something tied to one farm, such as a finished result.
 */
export function PageTools({ children, hideFarm = false }: { children?: React.ReactNode; hideFarm?: boolean }) {
  const slot = useContext(PageToolsSlot);
  if (!slot) return null;
  return createPortal(
    <>
      {hideFarm && <span data-hide-farm="" hidden />}
      {children}
    </>,
    slot
  );
}
