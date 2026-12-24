import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import {
  ArrowLeft,
  CheckCircle2,
  Pencil,
  RefreshCw,
  Send,
} from "lucide-react";
import { ConfirmDialog, ReviewDialog } from "@/components/shared/dialogs";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DailyReportContentCard } from "@/features/reports/components/DailyReportContentCard";
import { DailyReportDetailOverviewCard } from "@/features/reports/components/DailyReportDetailOverviewCard";
import { DailyReportSidebar } from "@/features/reports/components/DailyReportSidebar";
import {
  draftVersion,
  latestVersion,
  type AssignmentOption,
  type VersionReviewWithNumber,
} from "@/features/reports/helpers";
import {
  useCreateDraftRevisionMutation,
  useDailyReportDetailQuery,
  useDailyReportReviewMutation,
  useEmployeeDepartmentQuery,
  useSubmitDailyReportMutation,
  useVisibleAssignments,
} from "@/features/reports/queries";
import { ReportsNav } from "@/features/reports/ReportsNav";
import { usePageTitle } from "@/hooks";
import {
  PERMISSIONS,
  canViewEmployee,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import {
  errorMessage,
  formatDate,
  fullName,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function DailyReportDetailPage() {
  usePageTitle("Daily Report");
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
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

  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);

  const canAccessReports = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_VIEW);
  const hasSubmit = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const hasOversight = hasPermission(holder, PERMISSIONS.DAILY_REPORTS_OVERSIGHT);
  const hasDepartmentReview = hasPermission(
    holder,
    PERMISSIONS.DAILY_REPORTS_REVIEW_DEPARTMENT,
  );

  const reportQuery = useDailyReportDetailQuery(
    id,
    Boolean(id) && canAccessReports,
  );

  const report = reportQuery.data;
  const isOwner = Boolean(report && report.employeeId === user?.id);

  const employeeDepartmentId = report?.employee.departmentId ?? null;
  const sameDepartment =
    employeeDepartmentId !== null &&
    employeeDepartmentId === (user?.departmentId ?? null);

  /**
   * Backend department-review policy checks `departments.managerId === actor.id`.
   * The report detail exposes the employee's departmentId but not the manager id,
   * so resolve the department record only when that policy can apply.
   */
  const needsManagerLookup =
    !hasOversight &&
    hasDepartmentReview &&
    !isOwner &&
    sameDepartment;

  const departmentQuery = useEmployeeDepartmentQuery(
    employeeDepartmentId,
    needsManagerLookup,
  );

  const isDepartmentManager =
    needsManagerLookup &&
    departmentQuery.data?.managerId !== null &&
    departmentQuery.data?.managerId === user?.id;
  const canReview =
    !isOwner && (hasOversight || (hasDepartmentReview && isDepartmentManager));

  const assignmentsLookup = useVisibleAssignments(Boolean(report));
  const assignmentById = useMemo(
    () =>
      new Map<string, AssignmentOption>(
        assignmentsLookup.options.map((option) => [option.assignmentId, option]),
      ),
    [assignmentsLookup.options],
  );

  const latest = latestVersion(report);
  const draft = draftVersion(report);
  const latestReview = useMemo<VersionReviewWithNumber | null>(() => {
    if (!report) return null;
    let newest: VersionReviewWithNumber | null = null;
    for (const version of report.versions) {
      for (const review of version.reviews) {
        if (
          !newest ||
          new Date(review.reviewedAt).getTime() >
            new Date(newest.reviewedAt).getTime()
        ) {
          newest = { ...review, version: version.version };
        }
      }
    }
    return newest;
  }, [report]);

  const submitMutation = useSubmitDailyReportMutation();
  const revisionMutation = useCreateDraftRevisionMutation({
    onSuccess: (detail) => {
      setRevisionOpen(false);
      navigate(`/reports/${detail.id}/edit`);
    },
  });
  const reviewMutation = useDailyReportReviewMutation({
    onSuccess: () => setReviewOpen(false),
  });

  if (!canAccessReports) {
    return <Navigate to="/403" replace />;
  }

  if (!id) {
    return (
      <PageContainer>
        <ErrorState
          title="Report not specified"
          message="The daily report you are trying to view could not be identified."
        />
      </PageContainer>
    );
  }

  const awaitingManagerLookup = needsManagerLookup && departmentQuery.isLoading;

  if (reportQuery.isLoading || awaitingManagerLookup) {
    return (
      <PageContainer>
        <PageLoading label="Loading daily report…" />
      </PageContainer>
    );
  }

  if (reportQuery.isError || !report) {
    return (
      <PageContainer>
        <PageHeader
          title="Daily Report"
          breadcrumbs={[{ label: "Reports", to: "/reports" }, { label: "Report" }]}
        />
        <ErrorState
          title="Unable to load this daily report"
          message={errorMessage(
            reportQuery.error,
            "The report could not be loaded or you do not have access to it.",
          )}
          onRetry={() => void reportQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const versions = report.versions;
  const draftEditable =
    isOwner && hasSubmit && report.status === "draft" && draft !== null;
  const draftHasAccomplishments = Boolean(draft?.accomplishments.trim());
  const canRevise =
    isOwner &&
    hasSubmit &&
    latest !== null &&
    (report.status === "rejected" || report.status === "changes_requested");
  const canReviewLatest =
    canReview &&
    latest !== null &&
    report.status === "submitted" &&
    latest.submittedAt !== null &&
    latest.reviewState === "pending";
  const canOpenEmployee = canViewEmployee(holder, {
    id: report.employeeId,
    departmentId: report.employee.departmentId,
  });
  const employeeLink = isOwner
    ? "/profile"
    : canOpenEmployee
      ? `/employees/${report.employeeId}`
      : null;
  const statusNeedsRevision =
    report.status === "rejected" || report.status === "changes_requested";

  const handleSubmitDraft = async () => {
    if (!draftHasAccomplishments) return;
    try {
      await submitMutation.mutateAsync(report.id);
    } catch {
      // Error feedback is handled by the mutation hook.
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Daily Report"
        description={`Daily work report by ${fullName(report.employee)} for ${formatDate(
          report.reportDate,
          "EEEE, MMM d, yyyy",
        )}.`}
        breadcrumbs={[
          { label: "Reports", to: "/reports" },
          { label: formatDate(report.reportDate, "MMM d, yyyy") },
        ]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/reports">
                <ArrowLeft aria-hidden="true" />
                Back to Reports
              </Link>
            </Button>
            {draftEditable ? (
              <>
                <Button asChild variant="secondary">
                  <Link to={`/reports/${report.id}/edit`}>
                    <Pencil aria-hidden="true" />
                    Edit Draft
                  </Link>
                </Button>
                <Button
                  type="button"
                  loading={submitMutation.isPending}
                  disabled={submitMutation.isPending || !draftHasAccomplishments}
                  title={
                    !draftHasAccomplishments
                      ? "Add accomplishments to the draft before submitting."
                      : undefined
                  }
                  onClick={() => void handleSubmitDraft()}
                >
                  <Send aria-hidden="true" />
                  Submit Report
                </Button>
              </>
            ) : null}
            {canRevise ? (
              <Button
                type="button"
                variant="secondary"
                disabled={revisionMutation.isPending}
                onClick={() => setRevisionOpen(true)}
              >
                <RefreshCw aria-hidden="true" />
                New Revision
              </Button>
            ) : null}
            {canReviewLatest ? (
              <Button type="button" onClick={() => setReviewOpen(true)}>
                <CheckCircle2 aria-hidden="true" />
                Review Report
              </Button>
            ) : null}
          </>
        }
      />

      <ReportsNav />

      {draftEditable && !draftHasAccomplishments ? (
        <Alert variant="info" title="Accomplishments required before submitting">
          This draft has no accomplishments recorded. Edit the draft to describe
          what you accomplished before submitting it for review.
        </Alert>
      ) : null}

      {statusNeedsRevision ? (
        <Alert
          variant={report.status === "rejected" ? "danger" : "warning"}
          title={
            report.status === "rejected"
              ? "This report was rejected"
              : "Changes were requested on this report"
          }
        >
          {latestReview?.feedback
            ? `Reviewer feedback: ${latestReview.feedback}`
            : "Review the latest review decision below."}
          {canRevise
            ? " Create a new revision to update the report and submit it again."
            : ""}
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          <DailyReportDetailOverviewCard
            report={report}
            latest={latest}
            versions={versions}
            employeeLink={employeeLink}
          />
          <DailyReportContentCard
            versions={versions}
            selectedVersionId={selectedVersionId}
            onSelectVersion={setSelectedVersionId}
            assignmentById={assignmentById}
            assignmentsLoading={assignmentsLookup.query.isLoading}
            assignmentsError={assignmentsLookup.query.isError}
          />
        </div>

        <DailyReportSidebar
          report={report}
          latest={latest}
          latestReview={latestReview}
          versions={versions}
          canReviewLatest={canReviewLatest}
          canRevise={canRevise}
          revisionPending={revisionMutation.isPending}
          onReview={() => setReviewOpen(true)}
          onRevision={() => setRevisionOpen(true)}
        />
      </div>

      <ConfirmDialog
        open={revisionOpen}
        onOpenChange={(open) => {
          if (!revisionMutation.isPending) setRevisionOpen(open);
        }}
        title="Create Draft Revision"
        description={`Start a new draft revision for ${formatDate(
          report.reportDate,
          "MMM d, yyyy",
        )}? The latest content and assignment entries are copied into the new draft. Attachments from the previous version are not carried over.`}
        confirmLabel="Create Revision"
        loading={revisionMutation.isPending}
        onConfirm={async () => {
          try {
            await revisionMutation.mutateAsync(report.reportDate);
          } catch {
            // Error feedback is handled by the mutation hook.
          }
        }}
      />

      <ReviewDialog
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!reviewMutation.isPending) setReviewOpen(open);
        }}
        title={
          latest
            ? `Review Daily Report v${latest.version}`
            : "Review Daily Report"
        }
        description={
          <>
            Review the report submitted by {fullName(report.employee)} for{" "}
            {formatDate(report.reportDate, "MMM d, yyyy")}. Approving finalizes
            the report. Rejecting or requesting changes requires feedback so the
            employee can prepare a revised draft.
          </>
        }
        approveLabel="Approve Report"
        loading={reviewMutation.isPending}
        onSubmit={async (decision, feedback) => {
          try {
            await reviewMutation.mutateAsync({
              reportId: report.id,
              decision,
              feedback,
            });
          } catch {
            // Error feedback is handled by the mutation hook.
          }
        }}
      />
    </PageContainer>
  );
}
