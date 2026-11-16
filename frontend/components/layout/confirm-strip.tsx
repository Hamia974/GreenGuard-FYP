"use client";

import { useTranslations } from "next-intl";

import s from "./confirm-strip.module.css";

interface ConfirmStripProps {
  message: string;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** "Delete this …?" with Delete and Cancel, shown inside the row it is about. */
export function ConfirmStrip({ message, isBusy, onConfirm, onCancel }: ConfirmStripProps) {
  const tCommon = useTranslations("common");
  return (
    <div className={s.strip} role="alert">
      <span>{message}</span>
      <button type="button" className={s.danger} onClick={onConfirm} disabled={isBusy}>
        {isBusy ? tCommon("deleting") : tCommon("delete")}
      </button>
      <button type="button" className={s.ghost} onClick={onCancel} disabled={isBusy}>
        {tCommon("cancel")}
      </button>
    </div>
  );
}
