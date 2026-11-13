import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listNotifications } from "../api";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabaseClient";

// Near-real-time alerts: Supabase Realtime pushes new rows; a 60 s poll is the safety net.
export function useNotifications() {
  const { session } = useAuth();
  const userId = session?.user?.id;
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications(false),
    enabled: !!userId,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!userId) return undefined;
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
          const n = payload.new;
          if (n.severity !== "info" && "Notification" in window && Notification.permission === "granted") {
            new Notification(n.title, { body: n.body, icon: "/icons/icon-192.png" });
          }
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, queryClient]);

  return {
    notifications: query.data?.notifications || [],
    unreadCount: query.data?.unread_count || 0,
    loading: query.isLoading,
    refresh: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  };
}
