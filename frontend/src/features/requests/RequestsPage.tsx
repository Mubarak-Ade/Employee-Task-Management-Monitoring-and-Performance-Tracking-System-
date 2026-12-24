import { useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import { ArrowLeftRight } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getRequestColumns } from "@/features/requests/columns";
import { DecisionDialog, type DecisionTarget } from "@/features/requests/components/DecisionDialog";
import { RequestFilters } from "@/features/requests/components/RequestFilters";
import { WithdrawDialog } from "@/features/requests/components/WithdrawDialog";
import { STATUS_OPTIONS } from "@/features/requests/helpers";
import {
  useDecideReassignmentRequestMutation,
  useReassignmentRequestsQuery,
  useRequestEmployeesLookupQuery,
} from "@/features/requests/queries";
import type {
  ListReassignmentRequestsParams,
} from "@/features/requests/api";
import { usePageTitle } from "@/hooks";
import type {
  ReassignmentRequestView,
  ReassignmentStatus,
} from "@/lib/api/types";
import {
  canViewEmployees,
  canViewRequests,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage, fullName } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function RequestsPage() {
  usePageTitle("Reassignment Requests");
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const holder: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );

  const allowed = canViewRequests(holder);
  const canLookupPeople = canViewEmployees(holder);

  const [decisionTarget, setDecisionTarget] = useState<DecisionTarget | null>(
    null,
  );
  const [withdrawTarget, setWithdrawTarget] =
    useState<ReassignmentRequestView | null>(null);

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const rawStatus = searchParams.get("status") ?? "";
  const statusParam: ReassignmentStatus | "" = STATUS_OPTIONS.some(
    (option) => option.value === rawStatus,
  )
    ? (rawStatus as ReassignmentStatus)
    : "";

  const params: ListReassignmentRequestsParams = {
    page,
    limit: 20,
    ...(statusParam ? { status: statusParam } : {}),
  };

  const query = useReassignmentRequestsQuery(params, allowed);
  const employeesQuery = useRequestEmployeesLookupQuery(
    allowed && canLookupPeople,
  );
  const decisionMutation = useDecideReassignmentRequestMutation();

  const employeeNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const employee of employeesQuery.data?.items ?? []) {
      map.set(employee.id, fullName(employee));
    }
    return map;
  }, [employeesQuery.data]);

  const personLabel = (personId: string | null, fallback: string): string => {
    if (!personId) return "—";
    if (personId === user?.id) {
      return user ? `${fullName(user)} (you)` : "You";
    }
    return employeeNameById.get(personId) ?? fallback;
  };

  const updateParam = (key: string, value: string) => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.set("page", "1");
      return next;
    });
  };

  const clearFilters = () => setSearchParams(new URLSearchParams());

  if (!allowed) {
    return <Navigate to="/403" replace />;
  }

  const hasFilters = Boolean(statusParam);
  const total = query.data?.pagination.total ?? 0;
  const rows = query.data?.items ?? [];

  const columns = getRequestColumns({
    holder,
    currentUserId: user?.id,
    personLabel,
    isDeciding: decisionMutation.isPending,
    onDecide: (request, status) =>
      setDecisionTarget({ request, status }),
    onWithdraw: (request) => setWithdrawTarget(request),
  });

  return (
    <PageContainer>
      <PageHeader
        title="Reassignment Requests"
        description="Employee requests to be reassigned from a task assignment. Approving a request records a decision only — reassignment must still be performed from the task."
      />

      <Alert variant="info" title="Approval does not reassign automatically">
        When a request is approved, the task creator or a super admin must
        still open the task and reassign the assignment to another employee for
        the change to take effect.
      </Alert>

      <RequestFilters
        statusParam={statusParam}
        hasFilters={hasFilters}
        isLoading={query.isLoading}
        isError={query.isError}
        total={total}
        onStatusChange={(value) => updateParam("status", value)}
        onClearFilters={clearFilters}
      />

      {query.isError ? (
        <ErrorState
          title="Unable to load reassignment requests"
          message={errorMessage(
            query.error,
            "Reassignment requests could not be loaded.",
          )}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
          <DataTable
            columns={columns}
            data={rows}
            getRowId={(request) => request.id}
            loading={query.isLoading}
            caption="Reassignment requests"
            minWidthClass="min-w-[1120px]"
            emptyTitle={
              hasFilters
                ? "No requests match this status filter"
                : "No reassignment requests found"
            }
            emptyDescription={
              hasFilters
                ? "Reset the filter to see requests in other statuses."
                : "Employees can request reassignment of their own active assignment from the task details page."
            }
            emptyIcon={<ArrowLeftRight className="size-5" aria-hidden="true" />}
            emptyAction={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Reset filters
                </Button>
              ) : null
            }
            footer={
              query.data && query.data.items.length > 0 ? (
                <Pagination
                  pagination={query.data.pagination}
                  itemLabel="requests"
                  onPageChange={(nextPage) =>
                    updateParam("page", String(nextPage))
                  }
                />
              ) : null
            }
          />
        </section>
      )}

      <DecisionDialog
        target={decisionTarget}
        isPending={decisionMutation.isPending}
        onOpenChange={(open) => {
          if (!decisionMutation.isPending) {
            if (!open) setDecisionTarget(null);
          }
        }}
        onSubmit={(note) => {
          if (!decisionTarget) return;
          decisionMutation.mutate(
            {
              requestId: decisionTarget.request.id,
              status: decisionTarget.status,
              ...(note ? { decisionNote: note } : {}),
            },
            {
              onSuccess: () => setDecisionTarget(null),
            },
          );
        }}
      />

      <WithdrawDialog
        target={withdrawTarget}
        isPending={decisionMutation.isPending}
        onOpenChange={(open) => {
          if (!decisionMutation.isPending) {
            if (!open) setWithdrawTarget(null);
          }
        }}
        onConfirm={() => {
          if (!withdrawTarget) return;
          decisionMutation.mutate(
            {
              requestId: withdrawTarget.id,
              status: "withdrawn",
            },
            {
              onSuccess: () => setWithdrawTarget(null),
            },
          );
        }}
      />
    </PageContainer>
  );
}
