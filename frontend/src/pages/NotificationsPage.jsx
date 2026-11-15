import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "../api";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateViews";
import { SEVERITY_STYLES, optionLabel } from "../lib/constants";
import { formatDateTime } from "../i18n";

export default function NotificationsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const query = useQuery({ queryKey: ["notifications-page", unreadOnly], queryFn: () => listNotifications(unreadOnly) });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["notifications-page"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };
  const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">{t("notifications.title")}</h1>
          {query.isSuccess && <p className="text-sm text-gray-500 mt-1">{t("notifications.unread", { count: query.data.unread_count })}</p>}
        </div>
        <button onClick={() => readAll.mutate()} disabled={readAll.isPending}
          className="border border-gray-300 text-sm font-medium px-4 py-2 rounded-lg hover:bg-gray-50 shrink-0">{t("notifications.markAll")}</button>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-600">
        <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} /> {t("notifications.unreadOnly")}
      </label>

      {query.isLoading && <LoadingState />}
      {query.isError && <ErrorState message={query.error.message} onRetry={query.refetch} />}
      {query.isSuccess && query.data.notifications.length === 0 && <EmptyState title={t("notifications.emptyTitle")} hint={t("notifications.emptyHint")} />}
      {query.isSuccess && query.data.notifications.map((n) => (
        <div key={n.id} className={`border rounded-xl p-4 ${SEVERITY_STYLES[n.severity] || "bg-white border-gray-200"} ${n.is_read ? "opacity-70" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{n.title}</p>
              <p className="text-sm mt-1">{n.body}</p>
              <p className="text-xs opacity-70 mt-2">{formatDateTime(n.created_at)} · {optionLabel("notificationKind", n.kind)}</p>
            </div>
            {!n.is_read && (
              <button onClick={() => readOne.mutate(n.id)} className="text-xs font-medium underline shrink-0">{t("notifications.markRead")}</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
