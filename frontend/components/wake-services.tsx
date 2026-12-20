"use client";

import { useEffect } from "react";

let sent = false;

/**
 * Asks the backend to wake up (GET /api/v1/wake/) as soon as someone opens
 * the landing or sign-in pages. The hosted services sleep when idle; this
 * lets them start waking while the visitor reads or types, so signing in
 * and the first weather check wait less. The backend wakes the AI services
 * itself. Fire and forget: sent once per page load, failures are ignored.
 */
export function WakeServices() {
  useEffect(() => {
    if (sent) return;
    sent = true;
    void fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/wake/`, {
      cache: "no-store",
      credentials: "omit",
      keepalive: true,
    }).catch(() => {});
  }, []);
  return null;
}
