import { useTranslation } from "react-i18next";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { useNotifications } from "../../hooks/useNotifications";

export default function NotificationBell() {
  const { t } = useTranslation();
  const { unreadCount } = useNotifications();
  return (
    <Link to="/app/notifications" aria-label={t("notifications.bellLabel", { count: unreadCount })} className="relative p-2 rounded-lg hover:bg-green-700">
      <Bell className="w-5 h-5" />
      {unreadCount > 0 && (
        <span key={unreadCount} className="km-pop absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
