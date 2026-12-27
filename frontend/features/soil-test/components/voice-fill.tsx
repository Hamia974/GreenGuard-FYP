"use client";

import { Check, Loader2, Mic, RotateCcw, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { ListenButton } from "@/components/listen-button";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { type VoiceField, type VoiceFillResult, voiceFillSoilTest } from "@/features/module2/api";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../soil-intel.module.css";

const SW = 1.75;
/** One question's answer is short; recording stops by itself after this. */
const MAX_SECONDS = 45;

type Phase = "idle" | "recording" | "sending" | "done" | "error";

/** A format this browser can record that the speech service accepts. */
function recordingType(): string | undefined {
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return types.find((type) => MediaRecorder.isTypeSupported(type));
}

interface VoiceFillProps {
  /** The fields of the question on screen: what the farmer is answering. */
  fields: VoiceField[];
  /** The question as it is shown, for the "Listen" button. */
  question: string;
  /**
   * Puts the answers into the form (any layer the farmer spoke about) and
   * returns which of this question's fields are still empty.
   */
  onAnswers: (answers: VoiceFillResult["answers"]) => VoiceField[];
}

/**
 * "Say your answer" for one layer of the soil test: the farmer can hear the
 * question, answers it out loud (Urdu, Punjabi or English), and the answer is
 * selected in the form below for them to check. Says plainly what it did not
 * catch, so the farmer can say it again or tap it. Hidden on browsers that
 * cannot record.
 */
export function VoiceFill({ fields, question, onAnswers }: VoiceFillProps) {
  const t = useTranslations("soilTest.voice");
  const parseApiError = useParseApiError();
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ transcript: string; caught: number; missing: VoiceField[] } | null>(null);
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

  const send = async (audio: Blob) => {
    setPhase("sending");
    try {
      const heard = await voiceFillSoilTest(audio, fields);
      const missing = onAnswers(heard.answers);
      const caught = fields.filter((field) => !heard.missing.includes(field)).length;
      setResult({ transcript: heard.transcript, caught, missing });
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
    setResult(null);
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
  const listen = <ListenButton text={question} className={`${l.btnGlass} ${s.voiceButton}`} />;

  // No recording here: the farmer can still hear the question.
  if (!supported) return <div className={s.voice}>{listen}</div>;

  return (
    <section className={s.voice} aria-label={t("title")} data-phase={phase}>
      <div className={s.voiceButtons}>
        {listen}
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
          <button type="button" className={`${l.btnPrimary} ${s.voiceButton}`} onClick={start}>
            {phase === "idle" ? <Mic strokeWidth={SW} aria-hidden="true" /> : <RotateCcw strokeWidth={SW} aria-hidden="true" />}
            {phase === "idle" ? t("start") : t("again")}
          </button>
        )}
      </div>

      <div className={s.voiceText} aria-live="polite">
        {phase === "idle" && <p>{t("intro")}</p>}
        {phase === "recording" && (
          <p>
            <i className={s.voiceDot} aria-hidden="true" />
            {t("recording", { time: clock })}
          </p>
        )}
        {phase === "sending" && <p>{t("sending")}</p>}
        {phase === "done" && result && (
          <>
            {result.missing.length === 0 ? (
              <p className={s.voiceGood}>
                <Check strokeWidth={2.5} aria-hidden="true" />
                <b>{t("gotIt")}</b>
              </p>
            ) : (
              <p>
                <b>
                  {result.caught === 0
                    ? t("noneCaught")
                    : t("missedSome", { fields: result.missing.map((field) => t(`fields.${field}`)).join(t("listSeparator")) })}
                </b>
              </p>
            )}
            <p className={s.voiceHeard}>
              {/* The farmer may speak a different language from the page's, so the text keeps its own direction. */}
              {t("heard")} <bdi>“{result.transcript}”</bdi>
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
