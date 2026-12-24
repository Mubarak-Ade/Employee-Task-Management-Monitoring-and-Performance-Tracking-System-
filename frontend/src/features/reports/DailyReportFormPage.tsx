import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { ArrowLeft, Save, Send } from "lucide-react";
import { FormError } from "@/components/shared/form-error";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DailyReportAssignmentEntriesCard } from "@/features/reports/components/DailyReportAssignmentEntriesCard";
import { DailyReportAttachmentsCard } from "@/features/reports/components/DailyReportAttachmentsCard";
import { DailyReportDetailsFields } from "@/features/reports/components/DailyReportDetailsFields";
import {
  dailyReportFormSchema,
  type DailyReportFormValues,
} from "@/features/reports/form-schema";
import { draftVersion } from "@/features/reports/helpers";
import {
  useDailyReportDetailQuery,
  useSaveDailyReportMutation,
  useVisibleAssignments,
} from "@/features/reports/queries";
import { usePageTitle } from "@/hooks";
import type { AttachmentMetadata } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage, toDateInputValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function DailyReportFormPage({ mode }: { mode: "create" | "edit" }) {
  usePageTitle(mode === "create" ? "New Daily Report" : "Edit Daily Report");
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const canSubmit = permissions.includes(PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const canUpload = permissions.includes(PERMISSIONS.ATTACHMENTS_UPLOAD);
  const today = toDateInputValue();

  const reportQuery = useDailyReportDetailQuery(
    id,
    mode === "edit" && canSubmit && Boolean(id),
  );

  const report = reportQuery.data;
  const editableDraft = mode === "edit" ? draftVersion(report) : null;
  const reportEditable = Boolean(
    mode === "edit" &&
      report &&
      report.employeeId === user?.id &&
      report.status === "draft" &&
      editableDraft,
  );

  const assignmentsLookup = useVisibleAssignments(
    canSubmit && (mode === "create" || reportEditable),
  );

  const ownAssignmentOptions = useMemo(
    () =>
      assignmentsLookup.options
        .filter(
          (option) =>
            option.employeeId === user?.id &&
            option.assignmentStatus !== "cancelled",
        )
        .sort((a, b) =>
          `${a.taskTitle} ${a.responsibilityTitle ?? ""}`.localeCompare(
            `${b.taskTitle} ${b.responsibilityTitle ?? ""}`,
          ),
        ),
    [assignmentsLookup.options, user?.id],
  );

  const [attachments, setAttachments] = useState<AttachmentMetadata[]>([]);
  const initializedDraftId = useRef<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<DailyReportFormValues>({
    resolver: zodResolver(dailyReportFormSchema),
    defaultValues: {
      reportDate: mode === "create" ? today : "",
      accomplishments: "",
      challenges: "",
      outstandingActivities: "",
      remarks: "",
      entries: [],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "entries" });
  const watchedEntries = watch("entries");

  useEffect(() => {
    if (mode !== "edit" || !editableDraft || !report) return;
    if (initializedDraftId.current === editableDraft.id) return;
    initializedDraftId.current = editableDraft.id;
    reset({
      reportDate: report.reportDate,
      accomplishments: editableDraft.accomplishments ?? "",
      challenges: editableDraft.challenges ?? "",
      outstandingActivities: editableDraft.outstandingActivities ?? "",
      remarks: editableDraft.remarks ?? "",
      entries: editableDraft.entries.map((entry) => ({
        assignmentId: entry.assignmentId,
        activitySummary: entry.activitySummary,
      })),
    });
    setAttachments(editableDraft.attachments);
  }, [mode, editableDraft, report, reset]);

  const mutation = useSaveDailyReportMutation(mode, id, {
    onSuccess: (detail) => {
      navigate(`/reports/${detail.id}`, { replace: mode === "create" });
    },
  });

  const saveDraft = handleSubmit((values) => {
    void mutation
      .mutateAsync({
        values,
        submit: false,
        attachmentIds: attachments.map((attachment) => attachment.id),
      })
      .catch(() => undefined);
  });

  const saveAndSubmit = handleSubmit((values) => {
    if (!values.accomplishments.trim()) {
      setError("accomplishments", {
        type: "manual",
        message:
          "Accomplishments are required before submitting a daily report.",
      });
      return;
    }
    void mutation
      .mutateAsync({
        values,
        submit: true,
        attachmentIds: attachments.map((attachment) => attachment.id),
      })
      .catch(() => undefined);
  });

  if (!canSubmit) {
    return <Navigate to="/403" replace />;
  }

  if (mode === "edit") {
    if (!id) {
      return (
        <PageContainer>
          <ErrorState
            title="Report not specified"
            message="The daily report you are trying to edit could not be identified."
          />
        </PageContainer>
      );
    }
    if (reportQuery.isLoading) {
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
            title="Edit Daily Report"
            breadcrumbs={[
              { label: "Reports", to: "/reports" },
              { label: "Edit" },
            ]}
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
    if (!reportEditable) {
      return (
        <PageContainer>
          <PageHeader
            title="Edit Daily Report"
            breadcrumbs={[
              { label: "Reports", to: "/reports" },
              { label: "Report", to: `/reports/${report.id}` },
              { label: "Edit" },
            ]}
          />
          <Alert variant="warning" title="This report can no longer be edited">
            Only your unsubmitted draft daily reports can be edited. Submitted,
            approved, rejected or changes-requested reports keep their version
            history.
          </Alert>
          <div>
            <Button asChild variant="secondary">
              <Link to={`/reports/${report.id}`}>
                <ArrowLeft aria-hidden="true" />
                Back to Report
              </Link>
            </Button>
          </div>
        </PageContainer>
      );
    }
  }

  const backTo = mode === "edit" && report ? `/reports/${report.id}` : "/reports";
  const assignmentsTruncated =
    (assignmentsLookup.query.data?.pagination.total ?? 0) >
    (assignmentsLookup.query.data?.items.length ?? 0);

  return (
    <PageContainer>
      <PageHeader
        title={mode === "create" ? "New Daily Report" : "Edit Daily Report"}
        description={
          mode === "create" && report?.reportDate
            ? `Record accomplishments and assignment activity for ${report.reportDate}.`
            : "Record accomplishments, challenges, outstanding work and assignment activity. Save as draft or submit for supervisor review."
        }
        breadcrumbs={[
          { label: "Reports", to: "/reports" },
          ...(mode === "edit" && report
            ? [{ label: "Report", to: `/reports/${report.id}` }]
            : []),
          { label: mode === "create" ? "New" : "Edit" },
        ]}
        actions={
          <Button asChild variant="secondary">
            <Link to={backTo}>
              <ArrowLeft aria-hidden="true" />
              Back
            </Link>
          </Button>
        }
      />

      <form
        onSubmit={handleSubmit((values) => {
          void mutation
            .mutateAsync({
              values,
              submit: false,
              attachmentIds: attachments.map((attachment) => attachment.id),
            })
            .catch(() => undefined);
        })}
        noValidate
        className="flex flex-col gap-6"
        aria-label={
          mode === "create"
            ? "New daily report form"
            : "Edit daily report form"
        }
      >
        <FormError
          message={mutation.error ? errorMessage(mutation.error) : null}
        />

        <DailyReportDetailsFields
          mode={mode}
          today={today}
          pending={mutation.isPending}
          register={register}
          errors={errors}
        />

        <DailyReportAssignmentEntriesCard
          fields={fields}
          errors={errors}
          register={register}
          watchedEntries={watchedEntries}
          ownAssignmentOptions={ownAssignmentOptions}
          assignmentsLoading={assignmentsLookup.query.isLoading}
          assignmentsError={assignmentsLookup.query.isError}
          assignmentsErrorValue={assignmentsLookup.query.error}
          assignmentsTruncated={assignmentsTruncated}
          pending={mutation.isPending}
          onAppend={() =>
            append({ assignmentId: "", activitySummary: "" })
          }
          onRemove={remove}
        />

        <DailyReportAttachmentsCard
          canUpload={canUpload}
          attachments={attachments}
          onChange={setAttachments}
          pending={mutation.isPending}
        />

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button asChild variant="secondary">
            <Link to={backTo}>Cancel</Link>
          </Button>
          <Button
            type="button"
            variant="secondary"
            loading={mutation.isPending && mutation.variables?.submit === false}
            disabled={mutation.isPending}
            onClick={saveDraft}
          >
            <Save aria-hidden="true" />
            Save Draft
          </Button>
          <Button
            type="button"
            loading={mutation.isPending && mutation.variables?.submit === true}
            disabled={mutation.isPending}
            onClick={saveAndSubmit}
          >
            <Send aria-hidden="true" />
            {mode === "edit" ? "Save & Submit Report" : "Submit Report"}
          </Button>
        </div>
      </form>
    </PageContainer>
  );
}
