"use client";

import { Bell, BellOff, Loader2, Send } from "lucide-react";
import { isAxiosError } from "axios";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import l from "@/features/leaf-test/leaf-intel.module.css";
import {
  currentPushState,
  fetchPushSettings,
  type PushState,
  sendTestPush,
  turnOffPush,
  turnOnPush,
} from "@/features/notifications/push";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../profile-intel.module.css";

const SW = 1.75;

/** Turn Health buddy alerts on or off for this browser or phone (web push). */
export function PhoneAlertsCard() {
  const t = useTranslations("profile.pushAlerts");
  const parseApiError = useParseApiError();
  const [state, setState] = useState<PushState | "loading">("loading");
  const [serverReady, setServerReady] = useState(true);
  const [publicKey, setPublicKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const local = await currentPushState();
      if (!alive) return;
      setState(local);
      if (local === "unsupported") return;
      try {
        const settings = await fetchPushSettings();
        if (!alive) return;
        setServerReady(settings.enabled);
        setPublicKey(settings.public_key);
      } catch {
        if (alive) setServerReady(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const act = async (action: () => Promise<PushState | void>, done?: string) => {
    setBusy(true);
    setNote(null);
    try {
      const next = await action();
      if (next) setState(next);
      if (done) setNote(done);
    } catch (error) {
      // Errors from the browser itself (private window, push blocked) are not server errors.
      setNote(isAxiosError(error) ? parseApiError(error).message : t("browserFailed"));
    } finally {
      setBusy(false);
    }
  };

  const message =
    state === "loading"
      ? t("checking")
      : state === "unsupported"
        ? t("unsupported")
        : !serverReady
          ? t("notReady")
          : state === "blocked"
            ? t("blocked")
            : state === "on"
              ? t("on")
              : t("off");

  return (
    <div className={s.pushCard}>
      <p className={s.pushState} data-state={state}>
        {state === "on" ? <Bell strokeWidth={SW} aria-hidden="true" /> : <BellOff strokeWidth={SW} aria-hidden="true" />}
        <span>{message}</span>
      </p>
      <p className={s.pushHelp}>{t("help")}</p>

      {serverReady && (state === "off" || state === "on") && (
        <div className={s.pushActions}>
          {state === "off" ? (
            <button type="button" className={l.btnPrimary} disabled={busy} onClick={() => act(() => turnOnPush(publicKey), t("turnedOn"))}>
              {busy ? <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" /> : <Bell strokeWidth={SW} aria-hidden="true" />}
              {t("turnOn")}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={l.btnPrimary}
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    const result = await sendTestPush();
                    setNote(result.sent > 0 ? t("testSent") : t("testFailed"));
                  })
                }
              >
                <Send strokeWidth={SW} aria-hidden="true" />
                {t("test")}
              </button>
              <button type="button" className={l.btnGlass} disabled={busy} onClick={() => act(turnOffPush, t("turnedOff"))}>
                <BellOff strokeWidth={SW} aria-hidden="true" />
                {t("turnOff")}
              </button>
            </>
          )}
        </div>
      )}
      {note && (
        <p className={s.pushNote} role="status">
          {note}
        </p>
      )}
    </div>
  );
}
