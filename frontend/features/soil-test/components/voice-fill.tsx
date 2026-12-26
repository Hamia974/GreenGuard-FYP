"use client";

import { Loader2, Mic, RotateCcw, Square } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import l from "@/features/leaf-test/leaf-intel.module.css";
import { type VoiceFillResult, voiceFillSoilTest } from "@/features/module2/api";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../soil-intel.module.css";

const SW = 1.75;
/** The backend takes about a minute of speech; recording stops by itself then. */
const MAX_SECONDS = 60;

type Phase = "idle" | "recording" | "sending" | "done" | "error";

/** A format this browser can record that the speech service accepts. */
function recordingType(): string | undefined {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find((type) => MediaRecorder.isTypeSupported(type));
}

interface VoiceFillProps {
  /** Puts the answers into the form; returns how many were filled. */
  onAnswers: (answers: VoiceFillResult["answers"]) => number;
}

/**
 * "Speak your answers": the farmer describes the field in Urdu, Punjabi or
 * English; the backend picks out the soil test answers and they fill the form.
 * The farmer still checks every layer and sends the form as usual. Hidden on
 * browsers that cannot record.
 */
export function VoiceFill({ onAnswers }: VoiceFillProps) {
  const t = useTranslations("soilTest.voice");
  const locale = useLocale();
  const parseApiError = useParseApiError();
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [heard, setHeard] = useState<{ transcript: string; count: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && "MediaRecorder" in window);
    return () => {
      if (timer.current) clearInterval(timer.current);
      const active = recorder.current;
      if (active && active.state !== "inactive") {
        active.onstop = null;
        active.stop();
      }
      active?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (!supported) return null;

  const send = async (audio: Blob) => {
    setPhase("sending");
    try {
      const result = await voiceFillSoilTest(audio, locale);
      const count = onAnswers(result.answers);
      setHeard({ transcript: result.transcript, count });
      setPhase("done");
    } catch (failure) {
      setError(parseApiError(failure).message);
      setPhase("error");
    }
  };

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  };

  const start = async () => {
    setError(null);
    setHeard(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(t("micBlocked"));
      setPhase("error");
      return;
    }
    const type = recordingType();
    const active = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    active.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    active.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const audio = new Blob(chunks, { type: active.mimeType || type || "audio/webm" });
      if (audio.size === 0) {
        setError(t("nothingRecorded"));
        setPhase("error");
        return;
      }
      void send(audio);
    };
    recorder.current = active;
    active.start();
    setSeconds(0);
    setPhase("recording");
    const startedAt = Date.now();
    timer.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS) stop();
    }, 250);
  };

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <section className={s.voice} aria-label={t("title")} data-phase={phase}>
      {phase === "recording" ? (
        <button type="button" className={`${l.btnPrimary} ${s.voiceButton}`} onClick={stop}>
          <Square strokeWidth={SW} aria-hidden="true" />
          {t("stop")}
        </button>
      ) : phase === "sending" ? (
        <button type="button" className={`${l.btnGlass} ${s.voiceButton}`} disabled>
          <Loader2 strokeWidth={SW} aria-hidden="true" className={s.voiceSpin} />
          {t("working")}
        </button>
      ) : (
        <button type="button" className={`${l.btnGlass} ${s.voiceButton}`} onClick={start}>
          {phase === "idle" ? (
            <Mic strokeWidth={SW} aria-hidden="true" />
          ) : (
            <RotateCcw strokeWidth={SW} aria-hidden="true" />
          )}
          {phase === "idle" ? t("start") : t("again")}
        </button>
      )}

      <div className={s.voiceText} aria-live="polite">
        {phase === "idle" && <p>{t("intro")}</p>}
        {phase === "recording" && (
          <p>
            <i className={s.voiceDot} aria-hidden="true" />
            {t("recording", { time: clock })}
          </p>
        )}
        {phase === "sending" && <p>{t("sending")}</p>}
        {phase === "done" && heard && (
          <>
            <p>
              <b>{heard.count > 0 ? t("filled", { count: heard.count }) : t("noneFilled")}</b>
            </p>
            <p className={s.voiceHeard}>
              {/* The farmer may speak a different language from the page's, so the text keeps its own direction. */}
              {t("heard")} <bdi>“{heard.transcript}”</bdi>
            </p>
          </>
        )}
        {phase === "error" && error && (
          <p role="alert" className={s.voiceError}>
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
