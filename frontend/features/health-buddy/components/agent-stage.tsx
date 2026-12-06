"use client";

import { CheckCircle2, HeartPulse, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

import type { ToolName } from "../api";
import type { LiveCall } from "../use-live-calls";
import s from "./agent-stage.module.css";
import { TOOLS } from "./tools";

// The drawing is 760 x 460: the agent in the middle, its six tools on a ring round it,
// starting top right and going clockwise. Each tool writes in its own fixed space on the
// outer side of its dot (right-hand tools to the right, left-hand tools to the left).
const W = 760;
const H = 460;
const C = { x: 380, y: 222 };
const R = 150;
const NOTE_W = 245;
const NOTE_H = 66;
const AT = TOOLS.map((tool, i) => {
  const angle = ((-60 + i * 60) * Math.PI) / 180;
  const x = C.x + R * Math.cos(angle);
  const y = C.y + R * Math.sin(angle);
  const right = x > C.x;
  const from = right ? x + 32 : Math.max(0, x - 32 - NOTE_W);
  const width = right ? Math.min(NOTE_W, W - from) : x - 32 - from;
  return { ...tool, x, y, right, note: { left: from, top: y - NOTE_H / 2, width } };
});

/**
 * The Health buddy at work: the heart in the middle and its six tools round it. When it
 * calls a tool, the tool lights up mustard and a dash runs out along its line; when the
 * answer comes back it travels to the heart and is written next to the tool in green.
 * Every tool's words sit in a space of their own, so nothing covers anything else.
 * Between checks the last answers stay, dimmed; clicking a tool opens its graph.
 */
export function AgentStage({
  calls,
  active,
  thinking,
  running,
  health,
  caption,
  onPick,
}: {
  calls: LiveCall[];
  active: LiveCall | null;
  thinking: boolean;
  running: boolean;
  health: string;
  /** What the agent is doing, in words, under it. */
  caption: string;
  /** A tool was clicked (the page opens its graph). */
  onPick?: (tool: ToolName) => void;
}) {
  const t = useTranslations("healthBuddy");
  const last = (name: ToolName) => [...calls].reverse().find((call) => call.tool === name);

  const state = (name: ToolName) => {
    const call = last(name);
    if (active?.tool === name) return "calling";
    if (call?.arriving) return "arriving";
    if (call?.state === "done") return running ? "done" : "past";
    return "idle";
  };

  return (
    <div
      className={s.stage}
      data-running={running || undefined}
      data-health={health}
      data-thinking={thinking || undefined}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} aria-hidden="true">
        <circle cx={C.x} cy={C.y} r={R} className={s.orbit} />
        {AT.map((tool) => (
          <line
            key={tool.name}
            x1={C.x}
            y1={C.y}
            x2={tool.x}
            y2={tool.y}
            className={s.link}
            data-state={state(tool.name)}
          />
        ))}
        {/* The answer travelling back from the tool to the heart. */}
        {calls
          .filter((call) => call.arriving)
          .map((call) => {
            const tool = AT.find((item) => item.name === call.tool);
            return tool ? (
              <circle key={call.at} r={5} className={s.packet}>
                <animateMotion dur="0.8s" fill="freeze" path={`M ${tool.x} ${tool.y} L ${C.x} ${C.y}`} />
              </circle>
            ) : null;
          })}
      </svg>

      <span className={s.core} style={{ left: pct(C.x, W), top: pct(C.y, H) }}>
        <span className={s.ring} />
        <span className={s.ring} />
        <HeartPulse strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className={s.caption} style={{ left: pct(C.x, W), top: pct(438, H) }} aria-live="polite">
        {caption}
      </p>

      {AT.map((tool) => {
        const Icon = tool.icon;
        const call = last(tool.name);
        const toolState = state(tool.name);
        const name = t(`tools.names.${tool.name}`);
        const reply = toolState === "calling" ? t("tools.calling") : (call?.answer ?? "");
        const working = toolState === "calling" || toolState === "arriving" || toolState === "done";
        return (
          <div key={tool.name} className={s.tool} data-state={toolState}>
            <button
              type="button"
              className={s.dot}
              style={{ left: pct(tool.x, W), top: pct(tool.y, H) }}
              aria-label={reply ? `${name}: ${reply}` : name}
              onClick={() => onPick?.(tool.name)}
            >
              <Icon strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div
              className={s.note}
              data-side={tool.right ? "right" : "left"}
              style={{
                left: pct(tool.note.left, W),
                top: pct(tool.note.top, H),
                width: pct(tool.note.width, W),
                height: pct(NOTE_H, H),
              }}
              onClick={() => onPick?.(tool.name)}
              aria-hidden="true"
            >
              <p className={s.name}>
                {name}
                {working && <code>{tool.name}()</code>}
                {toolState === "calling" && <Loader2 strokeWidth={2} className="animate-spin" />}
                {(toolState === "done" || toolState === "arriving") && <CheckCircle2 strokeWidth={2} />}
              </p>
              {reply && <p className={s.reply}>{reply}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const pct = (value: number, of: number) => `${(value / of) * 100}%`;
