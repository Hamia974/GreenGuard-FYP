"use client";

import { createContext, useContext } from "react";
import { createPortal } from "react-dom";

/** The spot in the app header where a page can add its own controls. */
export const PageToolsSlot = createContext<HTMLElement | null>(null);

/**
 * Puts a page's own controls (for example "Check again") in the app header,
 * beside the farm picker. `hideFarm` hides the farm picker while the page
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
