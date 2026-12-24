import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/shared/dialogs";
import {
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { usePageTitle } from "@/hooks";
import type { PerformanceEvaluation } from "@/lib/api/types";
import {
  PERMISSIONS,
  canEvaluateEmployee,
  hasPermission,
} from "@/lib/permissions";
import { errorMessage, fullName } from "@/lib/utils";
import { usePermissionHolder } from "@/stores/auth-store";
import { AnalyticsNav } from "./AnalyticsNav";
import { EvaluationFormDialog } from "./EvaluationFormDialog";
import { MetricCards } from "./MetricCards";
import { PeriodFilter, useAnalyticsPeriodParams } from "./PeriodFilter";
import { EmployeeEvaluationsCard } from "./components/EmployeeEvaluationsCard";
import { EmployeeProfileCard } from "./components/EmployeeProfileCard";
import { analyticsLink, formatPeriodRange } from "./helpers";
import {
  useDeleteEvaluationMutation,
  useEmployeeAnalyticsQuery,
  useEmployeeEvaluationsQuery,
  useSaveEvaluationMutation,
} from "./queries";

const EVALUATIONS_PAGE_SIZE = 10;

export function EmployeeAnalyticsPage() {
  const { id = "" } = useParams();
  const periodParams = useAnalyticsPeriodParams();
  const holder = usePermissionHolder();
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvaluation, setEditingEvaluation] =
    useState<PerformanceEvaluation | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<PerformanceEvaluation | null>(null);

  useEffect(() => {
    setPage(1);
  }, [id, periodParams.from, periodParams.to]);

  const analyticsQuery = useEmployeeAnalyticsQuery(id, periodParams);

  const evaluationsQuery = useEmployeeEvaluationsQuery({
    employeeId: id,
    page,
    limit: EVALUATIONS_PAGE_SIZE,
  });

  useEffect(() => {
    const pagination = evaluationsQuery.data?.pagination;
    if (pagination && pagination.totalPages > 0 && page > pagination.totalPages) {
      setPage(pagination.totalPages);
    }
  }, [evaluationsQuery.data?.pagination, page]);

  const analytics = analyticsQuery.data;
  const employee = analytics?.employee;
  const evaluations = evaluationsQuery.data?.evaluations ?? [];
  const evaluationsPagination = evaluationsQuery.data?.pagination;

  usePageTitle(
    employee ? `${fullName(employee)} Analytics` : "Employee Analytics",
  );

  const canEvaluateTarget = Boolean(
    employee &&
      employee.isActive &&
      holder &&
      canEvaluateEmployee(holder, {
        id: employee.id,
        departmentId: employee.departmentId,
        role: employee.role,
        isActive: employee.isActive,
      }),
  );
  const canAuthorEvaluations = Boolean(
    holder &&
      (hasPermission(holder, PERMISSIONS.PERFORMANCE_EVALUATE_TEAM) ||
        hasPermission(holder, PERMISSIONS.PERFORMANCE_EVALUATE_ALL)),
  );

  const saveMutation = useSaveEvaluationMutation({
    employeeId: id,
    onSuccess: () => {
      setFormOpen(false);
      setEditingEvaluation(null);
    },
  });

  const deleteMutation = useDeleteEvaluationMutation({
    onSuccess: () => {
      setDeleteTarget(null);
    },
  });

  const openCreateDialog = () => {
    setEditingEvaluation(null);
    setFormOpen(true);
  };

  const openEditDialog = (evaluation: PerformanceEvaluation) => {
    setEditingEvaluation(evaluation);
    setFormOpen(true);
  };

  const overviewHref = analyticsLink("/analytics", periodParams);

  return (
    <PageContainer>
      <PageHeader
        title={employee ? fullName(employee) : "Employee Analytics"}
        description="Individual performance metrics and qualitative evaluations from live records."
        breadcrumbs={[
          { label: "Analytics", to: overviewHref },
          { label: employee ? fullName(employee) : "Employee" },
        ]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to={overviewHref}>
                <ArrowLeft aria-hidden="true" />
                Back
              </Link>
            </Button>
            {canEvaluateTarget ? (
              <Button type="button" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                New Evaluation
              </Button>
            ) : null}
          </>
        }
      />

      <AnalyticsNav />
      <PeriodFilter period={analytics?.period} />

      {analyticsQuery.isError ? (
        <ErrorState
          title="Unable to load employee analytics"
          message={errorMessage(
            analyticsQuery.error,
            "Employee analytics could not be loaded for the selected period.",
          )}
          onRetry={() => void analyticsQuery.refetch()}
        />
      ) : analyticsQuery.isLoading || !analytics || !employee ? (
        <>
          <MetricCards loading />
          <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
        </>
      ) : (
        <>
          <EmployeeProfileCard
            employee={employee}
            department={analytics.department}
          />

          <MetricCards metrics={analytics.metrics} />

          <EmployeeEvaluationsCard
            evaluations={evaluations}
            pagination={evaluationsPagination}
            isError={evaluationsQuery.isError}
            error={evaluationsQuery.error}
            onRetry={() => void evaluationsQuery.refetch()}
            isLoading={evaluationsQuery.isLoading}
            isFetching={evaluationsQuery.isFetching}
            canEvaluateTarget={canEvaluateTarget}
            canAuthorEvaluations={canAuthorEvaluations}
            holderId={holder?.id}
            onEdit={openEditDialog}
            onDelete={setDeleteTarget}
            onPageChange={setPage}
          />
        </>
      )}

      <EvaluationFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingEvaluation(null);
        }}
        employeeName={employee ? fullName(employee) : "Employee"}
        evaluation={editingEvaluation}
        defaultPeriodStart={analytics?.period.from ?? periodParams.from ?? ""}
        defaultPeriodEnd={analytics?.period.to ?? periodParams.to ?? ""}
        onSubmit={async (values) => {
          await saveMutation.mutateAsync({
            evaluationId: editingEvaluation?.id,
            values,
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null);
        }}
        title="Delete Evaluation"
        description={
          deleteTarget
            ? `This will permanently delete your evaluation for ${formatPeriodRange(
                deleteTarget.periodStart,
                deleteTarget.periodEnd,
              )}. This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteMutation.mutateAsync(deleteTarget.id);
          } catch (error) {
            toast.error(
              errorMessage(error, "Unable to delete this evaluation."),
            );
          }
        }}
      />
    </PageContainer>
  );
}
