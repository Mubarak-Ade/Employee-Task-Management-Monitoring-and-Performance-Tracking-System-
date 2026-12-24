import { useQuery } from "@tanstack/react-query";
import {
  runGlobalSearch,
  type SearchModuleFlags,
} from "@/features/search/api";
import { queryKeys } from "@/lib/api/keys";

export function useGlobalSearchQuery(
  queryParam: string,
  flags: SearchModuleFlags,
) {
  return useQuery({
    queryKey: queryKeys.search.all(queryParam),
    queryFn: () => runGlobalSearch(queryParam, flags),
    enabled:
      queryParam.trim().length > 0 &&
      (flags.employees || flags.tasks || flags.departments),
    staleTime: 30_000,
  });
}
