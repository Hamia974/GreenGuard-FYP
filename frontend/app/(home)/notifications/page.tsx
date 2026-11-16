"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { PageIntro } from "@/components/layout/page-intro";
import l from "@/features/leaf-test/leaf-intel.module.css";
import { NotificationRow } from "@/features/notifications/components/notification-row";
import { useDeleteNotification, useMarkNotificationAsRead, useNotifications } from "@/features/notifications/hooks";
import n from "@/features/notifications/notifications-intel.module.css";
import type { NotificationItem } from "@/features/notifications/types";
import { useParseApiError } from "@/lib/i18n/use-api-error";

export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const tPages = useTranslations("navigation.pages");
  const parseApiError = useParseApiError();
  const notifications = useNotifications();
  const markAsRead = useMarkNotificationAsRead();
  const deleteNotification = useDeleteNotification();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const records = notifications.data ?? [];
  const unread = records.filter((item) => !item.isRead);
  const read = records.filter((item) => item.isRead);

  const run = async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      setActionError(parseApiError(error).message);
    }
  };

  const renderGroup = (title: string, items: NotificationItem[], id: string) =>
    items.length > 0 && (
      <section className={n.group} aria-labelledby={id}>
        <h2 id={id} className={n.groupTitle}>
          {title}
          <span>{items.length}</span>
        </h2>
        <ul className={n.list}>
          {items.map((item) => (
            <NotificationRow
              key={item.notificationId}
              notification={item}
              isMarkingRead={markAsRead.isPending && markAsRead.variables === item.notificationId}
              isConfirmingDelete={confirmingId === item.notificationId}
              isDeleting={deleteNotification.isPending && confirmingId === item.notificationId}
              onMarkAsRead={() => run(() => markAsRead.mutateAsync(item.notificationId))}
              onRequestDelete={() => setConfirmingId(item.notificationId)}
              onCancelDelete={() => setConfirmingId(null)}
              onConfirmDelete={() =>
                run(async () => {
                  await deleteNotification.mutateAsync(item.notificationId);
                  setConfirmingId(null);
                })
              }
            />
          ))}
        </ul>
      </section>
    );

  return (
    <div className={l.page} data-intel-page="">
      <PageIntro title={tPages("notifications.title")} subtitle={tPages("notifications.subtitle")} />
      {actionError && (
        <p className={n.error} role="alert">
          {actionError}
        </p>
      )}

      {notifications.isLoading && (
        <div className={n.list} aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className={n.skeletonRow} />
          ))}
        </div>
      )}

      {!notifications.isLoading && notifications.isError && (
        <div className={l.emptyState} role="alert">
          <h2>{t("page.loadErrorTitle")}</h2>
          <p>{parseApiError(notifications.error).message}</p>
          <button type="button" className={l.btnGlass} onClick={() => notifications.refetch()}>
            {t("page.tryAgain")}
          </button>
        </div>
      )}

      {!notifications.isLoading && !notifications.isError && records.length === 0 && (
        <div className={l.emptyState}>
          <CheckCircle2 strokeWidth={1.75} className={n.emptyIcon} aria-hidden="true" />
          <h2>{t("emptyTitle")}</h2>
          <p>{t("emptyDescription")}</p>
        </div>
      )}

      {renderGroup(t("page.new"), unread, "notifications-new")}
      {renderGroup(t("page.earlier"), read, "notifications-earlier")}
    </div>
  );
}
