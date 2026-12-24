import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchNotificationById,
  listNotifications,
  markNotificationRead,
  type NotificationListParams,
} from "@/features/notifications/api";
import { queryKeys } from "@/lib/api/keys";
import { errorMessage } from "@/lib/utils";

export function useUnreadNotifications(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.unread,
    queryFn: () => listNotifications({ page: 1, limit: 1, status: "all" }),
    enabled,
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useNotificationsListQuery(params: NotificationListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.list(params),
    queryFn: () => listNotifications(params),
    enabled,
  });
}

export function useNotificationDetailQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.detail(id),
    queryFn: () => fetchNotificationById(id),
    enabled: enabled && Boolean(id),
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all,
      });
      toast.success("Notification marked as read");
    },
    onError: (error) => {
      toast.error(
        errorMessage(error, "Unable to mark this notification as read."),
      );
    },
  });
}

export function useMarkNotificationDetailReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(notificationId),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.notifications.detail(updated.id), updated);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.all,
        predicate: (notificationQuery) => notificationQuery.queryKey[1] !== "detail",
      });
      toast.success("Notification marked as read");
    },
    onError: (error) => {
      toast.error(
        errorMessage(error, "Unable to mark this notification as read."),
      );
    },
  });
}
