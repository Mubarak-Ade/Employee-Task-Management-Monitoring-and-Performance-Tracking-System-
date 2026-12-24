import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listEmployees } from "@/features/employees/api";
import {
  decideReassignmentRequest,
  listReassignmentRequests,
  type ListReassignmentRequestsParams,
} from "@/features/requests/api";
import { queryKeys } from "@/lib/api/keys";
import { errorMessage } from "@/lib/utils";

export function useReassignmentRequestsQuery(
  params: ListReassignmentRequestsParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.requests.list(params),
    queryFn: () => listReassignmentRequests(params),
    enabled,
  });
}

export function useRequestEmployeesLookupQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.employees.list({
      page: 1,
      limit: 100,
      scope: "request-people-lookup",
    }),
    queryFn: () => listEmployees({ page: 1, limit: 100 }),
    enabled,
    staleTime: 60_000,
  });
}

export interface DecideReassignmentRequestVariables {
  requestId: string;
  status: "approved" | "rejected" | "withdrawn";
  decisionNote?: string;
}

export function useDecideReassignmentRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      status,
      decisionNote,
    }: DecideReassignmentRequestVariables) =>
      decideReassignmentRequest(requestId, {
        status,
        ...(decisionNote ? { decisionNote } : {}),
      }),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.requests.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
      toast.success(
        variables.status === "approved"
          ? "Request approved — reassign the employee from the task to complete it."
          : variables.status === "rejected"
            ? "Reassignment request rejected"
            : "Reassignment request withdrawn",
      );
    },
    onError: (error, variables) => {
      toast.error(
        errorMessage(
          error,
          variables.status === "withdrawn"
            ? "Unable to withdraw this request."
            : "Unable to decide this reassignment request.",
        ),
      );
    },
  });
}
