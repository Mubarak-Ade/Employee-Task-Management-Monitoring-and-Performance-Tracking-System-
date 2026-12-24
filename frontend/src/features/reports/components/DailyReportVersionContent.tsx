import { ClipboardList, ShieldCheck } from "lucide-react";
import { AttachmentList } from "@/features/attachments/components";
import { StatusBadge } from "@/components/shared/status-badge";
import type { AssignmentOption } from "@/features/reports/helpers";
import type { DailyReportVersion } from "@/lib/api/types";
import { formatDateTime, fullName } from "@/lib/utils";

export function DailyReportVersionContent({
  version,
  assignmentById,
  assignmentsLoading,
  assignmentsError,
}: {
  version: DailyReportVersion;
  assignmentById: Map<string, AssignmentOption>;
  assignmentsLoading: boolean;
  assignmentsError: boolean;
}) {
  return (
    <>
      <section className="flex flex-col gap-2 border-t border-border pt-4">
        <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
          Accomplishments
        </h4>
        {version.accomplishments.trim() ? (
          <p className="whitespace-pre-line font-body text-body-md text-foreground">
            {version.accomplishments}
          </p>
        ) : (
          <p className="font-body text-body-sm text-muted-foreground">
            No accomplishments recorded in this version.
          </p>
        )}
      </section>

      {version.challenges ? (
        <section className="flex flex-col gap-2">
          <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Challenges
          </h4>
          <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
            {version.challenges}
          </p>
        </section>
      ) : null}

      {version.outstandingActivities ? (
        <section className="flex flex-col gap-2">
          <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Outstanding Activities
          </h4>
          <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
            {version.outstandingActivities}
          </p>
        </section>
      ) : null}

      {version.remarks ? (
        <section className="flex flex-col gap-2">
          <h4 className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Remarks
          </h4>
          <p className="whitespace-pre-line font-body text-body-md text-secondary-foreground">
            {version.remarks}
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
        {version.entries.length === 0 ? (
          <p className="rounded-sm border border-dashed border-border px-4 py-4 font-body text-body-sm text-muted-foreground">
            No assignment activity entries were included in this version.
          </p>
        ) : (
          <>
            {assignmentsError ? (
              <p className="font-body text-label-sm text-muted-foreground">
                Assignment details could not be loaded; assignment identifiers
                are shown instead.
              </p>
            ) : null}
            <ul className="flex flex-col gap-3">
              {version.entries.map((entry) => {
                const assignment = assignmentById.get(entry.assignmentId);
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
                        : assignmentsLoading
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
          attachments={version.attachments}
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
        {version.reviews.length === 0 ? (
          <p className="font-body text-body-sm text-muted-foreground">
            {version.submittedAt === null
              ? "Reviews become available after this version is submitted."
              : "No decision has been recorded for this version yet."}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {version.reviews.map((review) => (
              <li
                key={review.id}
                className="flex flex-col gap-1.5 rounded-sm border border-border bg-surface-secondary/30 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge kind="review" value={review.decision} />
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
    </>
  );
}
