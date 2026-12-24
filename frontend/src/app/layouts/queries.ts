import { useQuery } from "@tanstack/react-query";
import { listTasks } from "@/features/tasks/api";
import { queryKeys } from "@/lib/api/keys";

export function useSidebarTaskCountQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 1, scope: "sidebar-count" }),
    queryFn: () => listTasks({ page: 1, limit: 1 }),
    enabled,
    staleTime: 60_000,
  });
}
