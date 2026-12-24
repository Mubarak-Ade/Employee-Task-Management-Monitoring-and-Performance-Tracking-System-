import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ClipboardList, Plus, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AttachmentUploader } from "@/features/attachments/components";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  PageLoading,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  createDailyReport,
  getDailyReport,
  submitDailyReport,
  updateDailyReport,
} from "@/features/reports/api";
import {
  draftVersion,
  useVisibleAssignments,
} from "@/features/reports/helpers";
import { usePageTitle } from "@/hooks";
import { queryKeys } from "@/lib/api/keys";
import type { AttachmentMetadata, DailyReportDetail } from "@/lib/api/types";
import { PERMISSIONS, type PermissionHolder } from "@/lib/permissions";
import { errorMessage, fullName, toDateInputValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const entrySchema = z.object({
  assignmentId: z.string().min(1, "Select one of your assignments."),
  activitySummary: z
    .string()
    .trim()
    .min(1, "Describe the activity performed for this assignment.")
    .max(5000, "Activity summary must be 5000 characters or fewer."),
});

const dailyReportFormSchema = z
  .object({
    reportDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid report date."),
    accomplishments: z
      .string()
      .trim()
      .max(10000, "Accomplishments must be 10000 characters or fewer."),
    challenges: z
      .string()
      .trim()
      .max(5000, "Challenges must be 5000 characters or fewer."),
    outstandingActivities: z
      .string()
      .trim()
      .max(5000, "Outstanding activities must be 5000 characters or fewer."),
    remarks: z
      .string()
      .trim()
      .max(5000, "Remarks must be 5000 characters or fewer."),
    entries: z
      .array(entrySchema)
      .max(100, "At most 100 assignment entries are allowed."),
  })
  .superRefine((values, context) => {
    if (values.reportDate > toDateInputValue()) {
      context.addIssue({
        code: "custom",
        path: ["reportDate"],
        message: "Report date cannot be in the future.",
      });
    }
    const seen = new Set<string>();
    values.entries.forEach((entry, index) => {
      if (entry.assignmentId) {
        if (seen.has(entry.assignmentId)) {
          context.addIssue({
            code: "custom",
            path: ["entries", index, "assignmentId"],
            message: "This assignment is already included in the report.",
          });
        }
        seen.add(entry.assignmentId);
      }
    });
  });

type DailyReportFormValues = z.infer<typeof dailyReportFormSchema>;

interface SaveDailyReportVariables {
  values: DailyReportFormValues;
  submit: boolean;
  attachmentIds: string[];
}

export function DailyReportFormPage({ mode }: { mode: "create" | "edit" }) {
  usePageTitle(mode === "create" ? "New Daily Report" : "Edit Daily Report");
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
  const canSubmit = permissions.includes(PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const canUpload = permissions.includes(PERMISSIONS.ATTACHMENTS_UPLOAD);
  const today = toDateInputValue();

  const reportQuery = useQuery({
    queryKey: queryKeys.reports.detail(id),
    queryFn: () => getDailyReport(id),
    enabled: mode === "edit" && canSubmit && Boolean(id),
  });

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
            option.employeeId === user?.id && option.assignmentStatus !== "cancelled",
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

  const mutation = useMutation({
    mutationFn: async ({ values, submit, attachmentIds }: SaveDailyReportVariables) => {
      const content = {
        accomplishments: values.accomplishments.trim(),
        challenges: values.challenges.trim() || null,
        outstandingActivities: values.outstandingActivities.trim() || null,
        remarks: values.remarks.trim() || null,
        entries: values.entries.map((entry) => ({
          assignmentId: entry.assignmentId,
          activitySummary: entry.activitySummary.trim(),
        })),
        attachmentIds,
      };
      let detail: DailyReportDetail;
      if (mode === "edit") {
        detail = await updateDailyReport(id, content);
      } else {
        detail = await createDailyReport({
          reportDate: values.reportDate,
          ...content,
        });
      }
      if (submit) {
        detail = await submitDailyReport(detail.id);
      }
      return detail;
    },
    onSuccess: (detail, variables) => {
      queryClient.setQueryData(queryKeys.reports.detail(detail.id), detail);
      void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
      toast.success(
        variables.submit ? "Daily report submitted for review" : "Draft saved",
      );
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
        message: "Accomplishments are required before submitting a daily report.",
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
            breadcrumbs={[{ label: "Reports", to: "/reports" }, { label: "Edit" }]}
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
            Only your unsubmitted draft daily reports can be edited. Submitted, approved, rejected
            or changes-requested reports keep their version history.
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
        aria-label={mode === "create" ? "New daily report form" : "Edit daily report form"}
      >
        <FormError message={mutation.error ? errorMessage(mutation.error) : null} />

        <Card>
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md text-foreground">Report Details</h2>
              <p className="font-body text-body-sm text-muted-foreground">
                One daily report exists per employee and calendar day. Report dates use your
                browser's local calendar.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField
                label="Report date"
                htmlFor="daily-report-date"
                error={errors.reportDate?.message}
                hint={
                  mode === "edit"
                    ? "The report date cannot be changed after creation."
                    : "Defaults to today's local date."
                }
                required
              >
                <Input
                  id="daily-report-date"
                  type="date"
                  max={today}
                  disabled={mode === "edit" || mutation.isPending}
                  aria-invalid={errors.reportDate ? true : undefined}
                  {...register("reportDate")}
                />
              </FormField>
            </div>

            <FormField
              label="Accomplishments"
              htmlFor="daily-report-accomplishments"
              error={errors.accomplishments?.message}
              hint="Required before submitting. Describe the outcomes and work completed today."
              required
            >
              <Textarea
                id="daily-report-accomplishments"
                rows={6}
                placeholder="Summarize what you accomplished today…"
                disabled={mutation.isPending}
                aria-invalid={errors.accomplishments ? true : undefined}
                {...register("accomplishments")}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField
                label="Challenges"
                htmlFor="daily-report-challenges"
                error={errors.challenges?.message}
                hint="Optional blockers or difficulties encountered."
              >
                <Textarea
                  id="daily-report-challenges"
                  rows={4}
                  placeholder="Describe any challenges…"
                  disabled={mutation.isPending}
                  {...register("challenges")}
                />
              </FormField>
              <FormField
                label="Outstanding activities"
                htmlFor="daily-report-outstanding"
                error={errors.outstandingActivities?.message}
                hint="Optional work still in progress or carried forward."
              >
                <Textarea
                  id="daily-report-outstanding"
                  rows={4}
                  placeholder="Describe unfinished or upcoming work…"
                  disabled={mutation.isPending}
                  {...register("outstandingActivities")}
                />
              </FormField>
            </div>

            <FormField
              label="Remarks"
              htmlFor="daily-report-remarks"
              error={errors.remarks?.message}
              hint="Optional additional notes for your supervisor."
            >
              <Textarea
                id="daily-report-remarks"
                rows={3}
                placeholder="Additional notes…"
                disabled={mutation.isPending}
                {...register("remarks")}
              />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="flex items-center gap-2 font-headline text-headline-md text-foreground">
                <ClipboardList className="size-5 text-muted-foreground" aria-hidden="true" />
                Assignment Activity
              </h2>
              <p className="font-body text-body-sm text-muted-foreground">
                Optional entries connecting your daily work to your own assignments. Each assignment
                can appear once in a report.
              </p>
            </div>

            {assignmentsLookup.query.isError ? (
              <Alert variant="danger" title="Unable to load your assignments">
                {errorMessage(
                  assignmentsLookup.query.error,
                  "Assignment options for daily report entries could not be loaded.",
                )}
              </Alert>
            ) : null}
            {assignmentsTruncated ? (
              <Alert variant="info">
                Assignment options are loaded from the first 100 tasks visible to you. Your existing
                entries are preserved even if an assignment is not listed.
              </Alert>
            ) : null}

            {fields.length === 0 ? (
              <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
                No assignment activity entries added. You can save the report using accomplishments
                alone, or link work to specific assignments.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {fields.map((field, index) => {
                  const fieldErrors = errors.entries?.[index];
                  const selectedId = watchedEntries?.[index]?.assignmentId ?? "";
                  const selectedMissing =
                    selectedId &&
                    !ownAssignmentOptions.some(
                      (option) => option.assignmentId === selectedId,
                    );
                  return (
                    <fieldset
                      key={field.id}
                      className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                    >
                      <legend className="px-1 font-label text-label-md text-foreground">
                        Assignment entry {index + 1}
                      </legend>
                      <FormField
                        label="Assignment"
                        htmlFor={`daily-report-entry-assignment-${index}`}
                        error={fieldErrors?.assignmentId?.message}
                        required
                      >
                        <Select
                          id={`daily-report-entry-assignment-${index}`}
                          disabled={mutation.isPending}
                          aria-invalid={fieldErrors?.assignmentId ? true : undefined}
                          {...register(`entries.${index}.assignmentId`)}
                        >
                          <option value="">
                            {assignmentsLookup.query.isLoading
                              ? "Loading assignments…"
                              : "Select one of your assignments"}
                          </option>
                          {ownAssignmentOptions.map((option) => (
                            <option key={option.assignmentId} value={option.assignmentId}>
                              {option.taskTitle}
                              {option.responsibilityTitle
                                ? ` — ${option.responsibilityTitle}`
                                : " — General responsibility"}
                            </option>
                          ))}
                          {selectedMissing ? (
                            <option value={selectedId}>
                              Assignment {selectedId.slice(0, 8)} (not in current task list)
                            </option>
                          ) : null}
                        </Select>
                      </FormField>
                      <FormField
                        label="Activity summary"
                        htmlFor={`daily-report-entry-summary-${index}`}
                        error={fieldErrors?.activitySummary?.message}
                        required
                      >
                        <Textarea
                          id={`daily-report-entry-summary-${index}`}
                          rows={3}
                          placeholder="What did you work on for this assignment today?"
                          disabled={mutation.isPending}
                          aria-invalid={fieldErrors?.activitySummary ? true : undefined}
                          {...register(`entries.${index}.activitySummary`)}
                        />
                      </FormField>
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="danger-outline"
                          size="sm"
                          disabled={mutation.isPending}
                          onClick={() => remove(index)}
                        >
                          <Trash2 aria-hidden="true" />
                          Remove entry
                        </Button>
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            )}

            {errors.entries?.root?.message ? (
              <p className="font-body text-body-sm text-danger" role="alert">
                {errors.entries.root.message}
              </p>
            ) : null}

            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={mutation.isPending || fields.length >= 100}
                onClick={() => append({ assignmentId: "", activitySummary: "" })}
              >
                <Plus aria-hidden="true" />
                Add Assignment Entry
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-3 p-5 sm:p-6">
            <h2 className="font-headline text-headline-md text-foreground">Attachments</h2>
            {canUpload ? (
              <AttachmentUploader
                value={attachments}
                onChange={setAttachments}
                disabled={mutation.isPending}
                label="Supporting attachments"
                hint="Optional documents or images supporting this daily report. New revisions start without previous attachments."
              />
            ) : (
              <p className="font-body text-body-sm text-muted-foreground">
                Your role cannot upload attachments.
              </p>
            )}
          </CardContent>
        </Card>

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
