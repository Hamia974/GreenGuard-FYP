"use client";

import { useEffect, useState } from "react";

import type { BuddyCall, BuddyLive } from "./api";

const STEP_MS = 900; // one call appears at a time, so each is seen being called
const HOLD_MS = 700; // a call shows "calling" at least this long before its answer
const PACKET_MS = 900; // how long the answer travels back to the agent

export interface LiveCall extends BuddyCall {
  /** The answer has just arrived (the stage plays it travelling back to the agent). */
  arriving: boolean;
}

/**
 * The latest check's tool calls, revealed in their real order. The page polls every
 * second, and several fast calls can finish between two polls; revealing them one by
 * one keeps each call and answer visible. Past checks are shown complete at once.
 */
export function useLiveCalls(live: BuddyLive | undefined, running: boolean) {
  const calls = live?.calls ?? [];
  const runId = live?.run_id ?? null;
  const [view, setView] = useState({ runId: null as string | null, playing: false, shown: 0, at: [] as number[] });
  const [now, setNow] = useState(() => Date.now());

  // A new check starts the reveal from the first call; a past one is shown complete.
  if (view.runId !== runId) {
    setView({ runId, playing: running, shown: running ? 0 : calls.length, at: [] });
  }

  const playing = view.playing && (running || view.shown < calls.length);

  useEffect(() => {
    if (!view.playing) {
      if (view.shown !== calls.length) setView((v) => ({ ...v, shown: calls.length }));
      return;
    }
    if (view.shown >= calls.length) return;
    const id = setTimeout(
      () => setView((v) => ({ ...v, shown: v.shown + 1, at: [...v.at, Date.now()] })),
      view.shown === 0 ? 0 : STEP_MS,
    );
    return () => clearTimeout(id);
  }, [view.playing, view.shown, calls.length]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(id);
  }, [playing]);

  const shown: LiveCall[] = calls.slice(0, view.shown).map((call, index) => {
    const revealed = view.at[index];
    const held = revealed !== undefined && call.state === "done" && now - revealed < HOLD_MS;
    const arriving = revealed !== undefined && call.state === "done" && !held && now - revealed < HOLD_MS + PACKET_MS;
    return { ...call, state: held ? "calling" : call.state, arriving };
  });
  const active = [...shown].reverse().find((call) => call.state === "calling") ?? null;
  const allShown = view.shown >= calls.length;
  const thinking = running && !!live?.thinking && allShown && !active;

  return { calls: shown, active, thinking, playing, latest: shown[shown.length - 1] ?? null };
}
