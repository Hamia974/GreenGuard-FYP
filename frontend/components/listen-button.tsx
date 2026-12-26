"use client";

import { Square, Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

const SW = 1.75;

/** The phone's or browser's own voice for this language, if it has one. */
function pickVoice(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | null {
  const lang = locale.toLowerCase();
  const matching = voices.filter((voice) => voice.lang.toLowerCase().replace("_", "-").startsWith(lang));
  if (matching.length === 0) return null;
  // Prefer a Pakistani voice, then one that runs on the device.
  return (
    matching.find((voice) => voice.lang.toUpperCase().endsWith("PK")) ??
    matching.find((voice) => voice.localService) ??
    matching[0]
  );
}

/** Sentences, so long text is read in parts (some browsers stop reading after about 15 seconds). */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?۔؟])\s+/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

interface ListenButtonProps {
  /** What to read aloud, in the page's language. */
  text: string;
  className?: string;
}

/**
 * "Listen": reads the text aloud with the device's own voice, in the page's
 * language (Urdu or English). Nothing is sent anywhere. Hidden when the device
 * has no voice for that language, so it never reads Urdu with an English voice.
 */
export function ListenButton({ text, className }: ListenButtonProps) {
  const t = useTranslations("common.listen");
  const locale = useLocale();
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    // Voices often arrive a moment after the page loads.
    const update = () => setVoice(pickVoice(synth.getVoices(), locale));
    update();
    synth.addEventListener("voiceschanged", update);
    return () => {
      synth.removeEventListener("voiceschanged", update);
      synth.cancel();
    };
  }, [locale]);

  if (!voice || !text.trim()) return null;

  const stop = () => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  const start = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const parts = sentences(text);
    parts.forEach((part, index) => {
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.95;
      if (index === parts.length - 1) utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      synth.speak(utterance);
    });
    setSpeaking(true);
  };

  return (
    <button
      type="button"
      className={className}
      onClick={speaking ? stop : start}
      aria-pressed={speaking}
      data-print="hide"
    >
      {speaking ? <Square strokeWidth={SW} aria-hidden="true" /> : <Volume2 strokeWidth={SW} aria-hidden="true" />}
      {speaking ? t("stop") : t("start")}
    </button>
  );
}
