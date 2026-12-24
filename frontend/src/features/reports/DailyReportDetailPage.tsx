import { useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileText,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { AttachmentList } from "@/features/attachments/components";
import { ConfirmDialog, ReviewDialog } from "@/components/shared/dialogs";
import {
  DetailGrid,
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchDepartmentById } from "@/features/departments/api";
import {
  createDailyReport,
  getDailyReport,
  reviewDailyReport,
  submitDailyReport,
} from "@/features/reports/api";
import {
  draftVersion,
  latestVersion,
  useVisibleAssignments,
} from "@/features/reports/helpers";
import { ReportsNav } from "@/features/reports/ReportsNav";
import { usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type {
  DailyReportVersion,
  ReviewDecision,
} from "@/lib/api/types";
import {
  PERMISSIONS,
  canViewEmployee,
  hasPermission,
  type PermissionHolder,
} from "@/lib/permissions";
import {
  errorMessage,
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

type VersionReviewWithNumber = DailyReportVersion["reviews"][number] & {
  version: number;
};

export function DailyReportDetailPage() {
  usePageTitle("Daily Report");
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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

  const reportQuery = useQuery({
    queryKey: queryKeys.reports.detail(id),
    queryFn: () => getDailyReport(id),
    enabled: Boolean(id) && canAccessReports,
  });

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

  const departmentQuery = useQuery({
    queryKey: queryKeys.departments.detail(employeeDepartmentId ?? "none"),
    queryFn: () => fetchDepartmentById(employeeDepartmentId ?? ""),
    enabled: employeeDepartmentId !== null && needsManagerLookup,
    staleTime: 60_000,
  });

  const isDepartmentManager =
    needsManagerLookup &&
    departmentQuery.data?.managerId !== null &&
    departmentQuery.data?.managerId === user?.id;
  const canReview =
    !isOwner && (hasOversight || (hasDepartmentReview && isDepartmentManager));

  const assignmentsLookup = useVisibleAssignments(Boolean(report));
  const assignmentById = useMemo(
    () =>
      new Map(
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

  const submitMutation = useMutation({
    mutationFn: () => submitDailyReport(report?.id ?? ""),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success("Daily report submitted for review");
    },
  });

  const revisionMutation = useMutation({
    mutationFn: () =>
      createDailyReport({ reportDate: report?.reportDate ?? "" }),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      setRevisionOpen(false);
      toast.success("Draft revision created");
      navigate(`/reports/${detail.id}/edit`);
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      decision,
      feedback,
    }: {
      decision: ReviewDecision;
      feedback?: string;
    }) =>
      reviewDailyReport(report?.id ?? "", {
        decision,
        ...(feedback !== undefined ? { feedback } : {}),
      }),
    onSuccess: (detail) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      setReviewOpen(false);
    },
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
  const selectedVersion =
    versions.find((version) => version.id === selectedVersionId) ?? latest;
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
      await submitMutation.mutateAsync();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to submit this daily report."));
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
          <Card>
            <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <Avatar
                    initials={initials(
                      report.employee.firstName,
                      report.employee.lastName,
                    )}
                    size="lg"
                  />
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {employeeLink ? (
                        <Link
                          to={employeeLink}
                          className="font-label text-label-lg text-foreground hover:text-primary hover:underline"
                        >
                          {fullName(report.employee)}
                        </Link>
                      ) : (
                        <span className="font-label text-label-lg text-foreground">
                          {fullName(report.employee)}
                        </span>
                      )}
                      <StatusBadge kind="daily_report" value={report.status} />
                    </div>
                    <p className="truncate font-body text-body-sm text-muted-foreground">
                      {report.employee.email}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                  <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                    Report date
                  </span>
                  <span className="font-headline text-headline-sm text-foreground">
                    {formatDate(report.reportDate, "EEE, MMM d, yyyy")}
                  </span>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <DetailGrid
                  items={[
                    {
                      label: "Current status",
                      value: <StatusBadge kind="daily_report" value={report.status} />,
                    },
                    {
                      label: "Current version",
                      value: latest ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          Version {latest.version}
                          <StatusBadge kind="review" value={latest.reviewState} />
                        </span>
                      ) : (
                        "—"
                      ),
                    },
                    {
                      label: "Last updated",
                      value: formatDateTime(report.updatedAt),
                    },
                    {
                      label: "Submitted",
                      value: formatDateTime(latest?.submittedAt),
                    },
                    {
                      label: "Created",
                      value: formatDateTime(report.createdAt),
                    },
                    {
                      label: "Versions",
                      value: `${versions.length} recorded`,
                    },
                  ]}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Report Content</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!selectedVersion ? (
                <p className="font-body text-body-sm text-muted-foreground">
                  No versions have been recorded for this report yet.
                </p>
              ) : (
                <Tabs
                  value={selectedVersion.id}
                  onValueChange={(value) => setSelectedVersionId(value)}
                >
                  <TabsList
                    aria-label="Report versions"
                    className="max-w-full flex-wrap"
                  >
                    {versions.map((version) => (
                      <TabsTrigger key={version.id} value={version.id}>
                        Version {version.version}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  <TabsContent
                    value={selectedVersion.id}
                    className="flex flex-col gap-5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-headline text-headline-md text-foreground">
                          Version {selectedVersion.version}
                        </h3>
                        <StatusBadge
                          kind="review"
                          value={selectedVersion.reviewState}
                        />
                      </div>
                      <p className="font-body text-label-sm text-muted-foreground">
                        {selectedVersion.submittedAt
                          ? `Submitted ${formatDateTime(selectedVersion.submittedAt)}`
                          : `Draft created ${formatDateTime(selectedVersion.createdAt)} · Last saved ${formatDateTime(selectedVersion.updatedAt)}`}
                      </p>
                    </div>

                    <section className="flex flex-col gap-2 border-t border-border pt-4">
                      <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                        Accomplishments
                      </h4>
                      {selectedVersion.accomplishments.trim() ? (
                        <p className="whitespace-pre-line font-body text-body-md text-foreground">
                          {selectedVersion.accomplishments}
                        </p>
                      ) : (
                        <p className="font-body text-body-sm text-muted-foreground">
                          No accomplishments recorded in this version.
                        </p>
                      )}
                    </section>

                    {selectedVersion.challenges ? (
                      <section className="flex flex-col gap-2">
                        <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                          Challenges
                        </h4>
                        <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
                          {selectedVersion.challenges}
                        </p>
                      </section>
                    ) : null}

                    {selectedVersion.outstandingActivities ? (
                      <section className="flex flex-col gap-2">
                        <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                          Outstanding Activities
                        </h4>
                        <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
                          {selectedVersion.outstandingActivities}
                        </p>
                      </section>
                    ) : null}

                    {selectedVersion.remarks ? (
                      <section className="flex flex-col gap-2">
                        <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                          Remarks
                        </h4>
                        <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
                          {selectedVersion.remarks}
                        </p>
                      </section>
                    ) : null}

                    <section className="flex flex-col gap-3 border-t border-border pt-4">
                      <div className="flex flex-col gap-1">
                        <h4 className="flex items-center gap-2 font-headline text-headline-sm text-foreground">
                          <ClipboardList
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                          Assignment Activity
                        </h4>
                        <p className="font-body text-label-sm text-muted-foreground">
                          Assignments referenced in this report version.
                        </p>
                      </div>
                      {selectedVersion.entries.length === 0 ? (
                        <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
                          No assignment activity entries were included in this
                          version.
                        </p>
                      ) : (
                        <>
                          {assignmentsLookup.query.isError ? (
                            <p className="font-body text-label-sm text-muted-foreground">
                              Assignment details could not be loaded; assignment
                              identifiers are shown instead.
                            </p>
                          ) : null}
                          <ul className="flex flex-col gap-3">
                            {selectedVersion.entries.map((entry) => {
                              const assignment = assignmentById.get(
                                entry.assignmentId,
                              );
                              return (
                                <li
                                  key={entry.id}
                                  className="flex flex-col gap-1.5 rounded-md border border-border bg-surface-secondary/30 p-4"
                                >
                                  <span className="font-label text-label-md text-foreground">
                                    {assignment
                                      ? `${assignment.taskTitle}${
                                          assignment.responsibilityTitle
                                            ? ` — ${assignment.responsibilityTitle}`
                                            : " — General responsibility"
                                        }`
                                      : assignmentsLookup.query.isLoading
                                        ? "Loading assignment…"
                                        : `Assignment ${entry.assignmentId.slice(0, 8)}`}
                                  </span>
                                  <p className="whitespace-pre-line font-body text-body-sm text-secondary-foreground">
                                    {entry.activitySummary}
                                  </p>
                                </li>
                              );
                            })}
                          </ul>
                        </>
                      )}
                    </section>

                    <section className="flex flex-col gap-2 border-t border-border pt-4">
                      <h4 className="font-headline text-headline-sm text-foreground">
                        Attachments
                      </h4>
                      <AttachmentList
                        attachments={selectedVersion.attachments}
                        emptyLabel="No attachments for this version."
                      />
                    </section>

                    <section className="flex flex-col gap-3 border-t border-border pt-4">
                      <h4 className="flex items-center gap-2 font-headline text-headline-sm text-foreground">
                        <ShieldCheck
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        Reviews
                      </h4>
                      {selectedVersion.reviews.length === 0 ? (
                        <p className="font-body text-body-sm text-muted-foreground">
                          {selectedVersion.submittedAt === null
                            ? "Reviews become available after this version is submitted."
                            : "No decision has been recorded for this version yet."}
                        </p>
                      ) : (
                        <ul className="flex flex-col gap-3">
                          {selectedVersion.reviews.map((review) => (
                            <li
                              key={review.id}
                              className="flex flex-col gap-1.5 rounded-sm border border-border bg-surface-secondary/30 p-4"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge
                                  kind="review"
                                  value={review.decision}
                                />
                                <span className="font-label text-label-md text-foreground">
                                  {fullName(review.reviewer)}
                                </span>
                                <span className="font-body text-label-sm text-muted-foreground">
                                  {formatDateTime(review.reviewedAt)}
                                </span>
                              </div>
                              {review.feedback ? (
                                <p className="whitespace-pre-line font-body text-body-sm text-secondary-foreground">
                                  {review.feedback}
                                </p>
                              ) : (
                                <p className="font-body text-label-sm text-muted-foreground">
                                  No feedback provided.
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </TabsContent>
                </Tabs>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Report Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <Avatar
                  initials={initials(
                    report.employee.firstName,
                    report.employee.lastName,
                  )}
                />
                <div className="min-w-0">
                  <p className="truncate font-label text-label-md text-foreground">
                    {fullName(report.employee)}
                  </p>
                  <p className="truncate font-body text-label-sm text-muted-foreground">
                    {report.employee.email}
                  </p>
                </div>
              </div>
              <dl className="flex flex-col gap-2.5 border-t border-border pt-4 font-body text-body-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd>
                    <StatusBadge kind="daily_report" value={report.status} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Report date</dt>
                  <dd className="text-foreground">
                    {formatDate(report.reportDate, "MMM d, yyyy")}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Versions</dt>
                  <dd className="tabular-nums text-foreground">
                    {versions.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Submitted</dt>
                  <dd className="text-foreground">
                    {formatDateTime(latest?.submittedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Last updated</dt>
                  <dd className="text-foreground">
                    {formatDateTime(report.updatedAt)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {latestReview ? (
            <Card>
              <CardHeader>
                <CardTitle>Latest Review</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge kind="review" value={latestReview.decision} />
                  <span className="font-body text-label-sm text-muted-foreground">
                    Version {latestReview.version}
                  </span>
                </div>
                <p className="font-body text-body-sm text-secondary-foreground">
                  {fullName(latestReview.reviewer)} ·{" "}
                  {formatDateTime(latestReview.reviewedAt)}
                </p>
                {latestReview.feedback ? (
                  <div className="flex flex-col gap-1 border-t border-border pt-3">
                    <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                      Feedback
                    </span>
                    <p className="whitespace-pre-line font-body text-body-sm text-foreground">
                      {latestReview.feedback}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canReviewLatest ? (
            <Card>
              <CardHeader>
                <CardTitle>Supervisor Review</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="font-body text-body-sm text-secondary-foreground">
                  Version {latest?.version} was submitted{" "}
                  {formatDateTime(latest?.submittedAt)} and is awaiting your
                  decision. Approving finalizes the report; rejecting or
                  requesting changes lets the employee submit a revised
                  version.
                </p>
                <Button type="button" onClick={() => setReviewOpen(true)}>
                  <CheckCircle2 aria-hidden="true" />
                  Review Report
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {canRevise ? (
            <Card>
              <CardHeader>
                <CardTitle>Next Step</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="font-body text-body-sm text-secondary-foreground">
                  Start a new draft revision to update this report. The latest
                  content and assignment entries are copied into the draft;
                  previous attachments are not carried over.
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={revisionMutation.isPending}
                  onClick={() => setRevisionOpen(true)}
                >
                  <RefreshCw aria-hidden="true" />
                  New Revision
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {report.status === "approved" ? (
            <Card>
              <CardContent className="flex items-start gap-2 p-4 font-body text-body-sm text-secondary-foreground">
                <FileText
                  className="mt-0.5 size-4 shrink-0 text-success"
                  aria-hidden="true"
                />
                This daily report has been approved and is final.
              </CardContent>
            </Card>
          ) : null}
        </aside>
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
            await revisionMutation.mutateAsync();
          } catch (error) {
            toast.error(
              errorMessage(error, "Unable to create a draft revision."),
            );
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
            await reviewMutation.mutateAsync({ decision, feedback });
            toast.success(
              decision === "approved"
                ? "Daily report approved"
                : decision === "rejected"
                  ? "Daily report rejected"
                  : "Changes requested on daily report",
            );
          } catch (error) {
            toast.error(
              errorMessage(error, "Unable to record the review decision."),
            );
          }
        }}
      />
    </PageContainer>
  );
}
