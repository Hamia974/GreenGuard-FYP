"use client";

import { Bell, Check, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { ConfirmStrip } from "@/components/layout/confirm-strip";
import type { NotificationItem } from "@/features/notifications/types";

import s from "../notifications-intel.module.css";

const SW = 1.75;

interface NotificationRowProps {
  notification: NotificationItem;
  isMarkingRead: boolean;
  isConfirmingDelete: boolean;
  isDeleting: boolean;
  onMarkAsRead: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

/** One notification: what happened and when, with mark-as-read and delete. */
export function NotificationRow({
  notification,
  isMarkingRead,
  isConfirmingDelete,
  isDeleting,
  onMarkAsRead,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: NotificationRowProps) {
  const t = useTranslations("notifications");
  const format = useFormatter();
  const unread = !notification.isRead;

  return (
    <li className={s.row} data-unread={unread || undefined}>
      <span className={s.icon} aria-hidden="true">
        <Bell strokeWidth={SW} />
      </span>
      <div className={s.body}>
        {/* Title and message are server-stored text, shown as delivered. */}
        <h3 dir="auto">
          {unread && <span className="sr-only">{t("card.unread")}: </span>}
          {notification.title}
        </h3>
        <p dir="auto">{notification.message}</p>
        <time dateTime={notification.createdAt}>
          {format.relativeTime(new Date(notification.createdAt))} ·{" "}
          {format.dateTime(new Date(notification.createdAt), "dateTimeMedium")}
        </time>
      </div>
      <div className={s.actions}>
        {unread && (
          <button type="button" className={s.markRead} onClick={onMarkAsRead} disabled={isMarkingRead}>
            <Check strokeWidth={2} aria-hidden="true" />
            {isMarkingRead ? t("card.marking") : t("card.markAsRead")}
          </button>
        )}
        <button
          type="button"
          className={s.delete}
          onClick={onRequestDelete}
          aria-label={t("page.delete", { title: notification.title })}
          title={t("page.deleteShort")}
        >
          <Trash2 strokeWidth={SW} aria-hidden="true" />
        </button>
      </div>
      {isConfirmingDelete && (
        <ConfirmStrip
          message={t("card.confirmDelete")}
          isBusy={isDeleting}
          onConfirm={onConfirmDelete}
          onCancel={onCancelDelete}
        />
      )}
    </li>
  );
}
