"use client";

import { isAxiosError } from "axios";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import {
  currentPushState,
  fetchPushSettings,
  type PushState,
  sendTestPush,
  turnOnPush,
} from "@/features/notifications/push";
import { useParseApiError } from "@/lib/i18n/use-api-error";

import s from "../health-buddy.module.css";

/**
 * Whether the Health buddy's alerts reach this phone or computer, with the switch right
 * here (it is also on the Profile page). Uses the Profile page's words.
 */
export function BuddyAlerts() {
  const t = useTranslations("profile.pushAlerts");
  const parseApiError = useParseApiError();
  const [state, setState] = useState<PushState | "loading">("loading");
  const [key, setKey] = useState<string | null>(null);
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
        if (alive) setKey(settings.enabled ? settings.public_key : null);
      } catch {
        if (alive) setKey(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const act = async (action: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await action());
    } catch (error) {
      setNote(isAxiosError(error) ? parseApiError(error).message : t("browserFailed"));
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") return null;
  // Say why there is no switch (an iPhone browser tab, an in-app browser), rather than hide it.
  if (state === "unsupported") {
    return (
      <div className={s.alerts} data-state={state}>
        <p>
          <BellOff aria-hidden="true" />
          {t("unsupported")}
        </p>
      </div>
    );
  }
  if (!key) return null;

  return (
    <div className={s.alerts} data-state={state}>
      <p>
        {state === "on" ? <Bell aria-hidden="true" /> : <BellOff aria-hidden="true" />}
        {state === "blocked" ? t("blocked") : state === "on" ? t("on") : t("off")}
      </p>
      {state === "off" && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act(async () => {
              const next = await turnOnPush(key);
              setState(next);
              return next === "on" ? t("turnedOn") : next === "blocked" ? t("blocked") : "";
            })
          }
        >
          {busy && <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />}
          {t("turnOn")}
        </button>
      )}
      {state === "on" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => act(async () => ((await sendTestPush()).sent > 0 ? t("testSent") : t("testFailed")))}
        >
          {busy && <Loader2 strokeWidth={2} className="animate-spin" aria-hidden="true" />}
          {t("test")}
        </button>
      )}
      {note && <span role="status">{note}</span>}
    </div>
  );
}
