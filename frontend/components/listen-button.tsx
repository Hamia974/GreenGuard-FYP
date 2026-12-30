"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, Square, Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { apiClient } from "@/lib/api-client";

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

interface SpeechStatus {
  available: boolean;
  languages: string[];
}

/** Whether the backend can read aloud (Azure Speech), asked once per visit. */
function useServerSpeech() {
  return useQuery({
    queryKey: ["speech-status"],
    queryFn: async () => (await apiClient.get<{ data: SpeechStatus }>("/speech/")).data.data,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
}

// Audio already fetched this visit, by language and text, so a second Listen plays at once.
const fetchedAudio = new Map<string, string>();

async function serverAudio(text: string, lang: string): Promise<string> {
  const key = `${lang}\n${text}`;
  const known = fetchedAudio.get(key);
  if (known) return known;
  const { data } = await apiClient.post<Blob>("/speech/", { text, lang }, { responseType: "blob", timeout: 45_000 });
  const url = URL.createObjectURL(data);
  fetchedAudio.set(key, url);
  return url;
}

interface ListenButtonProps {
  /** What to read aloud, in the page's language. */
  text: string;
  className?: string;
}

/**
 * "Listen": reads the text aloud in the page's language (Urdu or English).
 * When the backend has Azure Speech for that language it reads it, so every
 * device hears the same chosen voice. Otherwise, or if that fails, the
 * device's own voice is used. Hidden when neither can, so it never reads Urdu
 * with an English voice.
 */
export function ListenButton({ text, className }: ListenButtonProps) {
  const t = useTranslations("common.listen");
  const locale = useLocale();
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Each press gets a number, so audio that arrives after Stop is not played.
  const pressRef = useRef(0);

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

  useEffect(
    () => () => {
      pressRef.current += 1;
      audioRef.current?.pause();
    },
    [],
  );

  const server = useServerSpeech();
  const useServer = Boolean(server.data?.available && server.data.languages.includes(locale));

  if ((!voice && !useServer) || !text.trim()) return null;

  const stop = () => {
    pressRef.current += 1;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    audioRef.current?.pause();
    setSpeaking(false);
    setLoading(false);
  };

  const speakOnDevice = (deviceVoice: SpeechSynthesisVoice) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const parts = sentences(text);
    parts.forEach((part, index) => {
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.voice = deviceVoice;
      utterance.lang = deviceVoice.lang;
      utterance.rate = 0.95;
      if (index === parts.length - 1) utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      synth.speak(utterance);
    });
    setSpeaking(true);
  };

  const speakFromServer = async () => {
    const press = ++pressRef.current;
    setFailed(false);
    setSpeaking(true);
    setLoading(true);
    try {
      const url = await serverAudio(text, locale);
      if (press !== pressRef.current) return;
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => {
        setSpeaking(false);
        setFailed(true);
      };
      await audio.play();
    } catch {
      if (press !== pressRef.current) return;
      // The device's own voice, if it has one, rather than nothing.
      if (voice) {
        speakOnDevice(voice);
        return;
      }
      setSpeaking(false);
      setFailed(true);
    } finally {
      if (press === pressRef.current) setLoading(false);
    }
  };

  const start = () => {
    if (useServer) void speakFromServer();
    else if (voice) speakOnDevice(voice);
  };

  const Icon = loading ? Loader2 : speaking ? Square : Volume2;
  return (
    <button
      type="button"
      className={className}
      onClick={speaking ? stop : start}
      aria-pressed={speaking}
      aria-busy={loading}
      data-print="hide"
    >
      <Icon strokeWidth={SW} className={loading ? "animate-spin" : undefined} aria-hidden="true" />
      {speaking ? t("stop") : failed ? t("retry") : t("start")}
    </button>
  );
}
