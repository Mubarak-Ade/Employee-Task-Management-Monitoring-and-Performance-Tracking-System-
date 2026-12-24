import { Link, Navigate } from "react-router";
import { Plus } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { OverviewPreviewCard } from "@/features/reports/components/OverviewPreviewCard";
import { OverviewQuickActionsCard } from "@/features/reports/components/OverviewQuickActionsCard";
import { OverviewSummaryCards } from "@/features/reports/components/OverviewSummaryCards";
import { useReportsOverviewQueries } from "@/features/reports/queries";
import { ReportsNav } from "@/features/reports/ReportsNav";
import { usePageTitle } from "@/hooks";
import {
  PERMISSIONS,
  canReviewDailyReports,
  canViewDailyReports,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

export function ReportsOverviewPage() {
  usePageTitle("Activity Reports");
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const holder: PermissionHolder = {
    id: user?.id ?? "",
    role: user?.role ?? "",
    departmentId: user?.departmentId ?? null,
    permissions,
  };

  const canView = canViewDailyReports(holder);
  const canSubmit = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const canReview = canReviewDailyReports(holder);
  const hasOversight = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_OVERSIGHT);
  const hasDepartmentReview = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT);

  const { countQueries, previewQuery } = useReportsOverviewQueries({
    canView,
    canSubmit,
    canReview,
  });

  if (!canView) {
    return <Navigate to="/403" replace />;
  }

  const total = countQueries[0]?.data?.pagination.total ?? 0;
  const drafts = countQueries[1]?.data?.pagination.total ?? 0;
  const pending = countQueries[2]?.data?.pagination.total ?? 0;

  const scopeLabel = hasOversight
    ? "All reports"
    : hasDepartmentReview
      ? "Department reports"
      : "My reports";
  const scopeDescription = hasOversight
    ? "Institution-wide oversight scope"
    : hasDepartmentReview
      ? "Staff in departments where you are the designated manager"
      : "Reports you have authored";

  return (
    <PageContainer>
      <PageHeader
        title="Activity Reports"
        description="Daily work reports, pending supervisor reviews and revision history."
        actions={
          canSubmit ? (
            <Button asChild>
              <Link to="/reports/new">
                <Plus aria-hidden="true" />
                New Daily Report
              </Link>
            </Button>
          ) : null
        }
      />

      <ReportsNav />

      <OverviewSummaryCards
        canSubmit={canSubmit}
        canReview={canReview}
        total={total}
        drafts={drafts}
        pending={pending}
        totalLoading={countQueries[0]?.isLoading ?? false}
        draftsLoading={countQueries[1]?.isLoading ?? false}
        pendingLoading={countQueries[2]?.isLoading ?? false}
        scopeLabel={scopeLabel}
        scopeDescription={scopeDescription}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <OverviewPreviewCard
          canReview={canReview}
          canSubmit={canSubmit}
          reports={previewQuery.data?.items ?? []}
          isLoading={previewQuery.isLoading}
          isError={previewQuery.isError}
          error={previewQuery.error}
          onRetry={() => void previewQuery.refetch()}
        />
        <OverviewQuickActionsCard canSubmit={canSubmit} canReview={canReview} />
      </div>
    </PageContainer>
  );
}
