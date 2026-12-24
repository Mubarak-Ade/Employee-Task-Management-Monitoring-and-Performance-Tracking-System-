import { Link } from "react-router";
import { ArrowLeftRight, ClipboardCheck } from "lucide-react";
import { ErrorState } from "@/components/shared/page";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ListEmpty } from "@/features/dashboard/components/ListEmpty";
import { ListSkeleton } from "@/features/dashboard/components/ListSkeleton";
import { SurfaceCard } from "@/features/dashboard/components/SurfaceCard";
import type { ApprovalRow, ApprovalTarget } from "@/features/dashboard/types";

export function PendingApprovalsCard({
  approvals,
  isLoading,
  isError,
  errorText,
  onRetry,
  canReviewReports,
  canSeeRequests,
  canDecideRequests,
  onApprove,
}: {
  approvals: ApprovalRow[];
  isLoading: boolean;
  isError: boolean;
  errorText: string;
  onRetry: () => void;
  canReviewReports: boolean;
  canSeeRequests: boolean;
  canDecideRequests: boolean;
  onApprove: (target: ApprovalTarget) => void;
}) {
  const visibleApprovals = approvals.slice(0, 5);

  return (
    <SurfaceCard ariaLabelledBy="pending-approvals-heading">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2
            id="pending-approvals-heading"
            className="font-headline text-headline-md text-foreground"
          >
            Pending Requests &amp; Approvals
          </h2>
          <p className="font-body text-body-sm text-secondary-foreground">
            Items requiring your authorization across tasks, reports,
            and staffing.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-sm border border-warning bg-card px-2 py-1 font-label text-label-sm text-warning tabular-nums">
          {isLoading
            ? "Checking queue"
            : `${approvals.length} pending`}
        </span>
      </div>

      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError && approvals.length === 0 ? (
        <ErrorState
          className="py-6"
          title="Unable to load approvals"
          message={errorText}
          onRetry={onRetry}
        />
      ) : approvals.length === 0 ? (
        <ListEmpty
          icon={<ClipboardCheck className="size-4" aria-hidden="true" />}
          title="No approvals waiting"
          description="Submitted daily reports and reassignment requests that need your decision will appear here."
        />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {visibleApprovals.map((approval) => (
              <li
                key={approval.key}
                className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {approval.avatarInitials ? (
                    <Avatar
                      initials={approval.avatarInitials}
                      size="md"
                      className="size-9 shrink-0 border border-border"
                    />
                  ) : (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-secondary text-secondary-foreground">
                      <ArrowLeftRight
                        className="size-4"
                        aria-hidden="true"
                      />
                    </span>
                  )}
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-label text-label-md text-foreground">
                      {approval.title}
                    </span>
                    <span className="truncate font-body text-body-sm text-muted-foreground">
                      {approval.subtitle}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    aria-label={approval.approveLabel}
                    onClick={() =>
                      onApprove(approval.target)
                    }
                  >
                    Approve
                  </Button>
                  <Button asChild variant="secondary" size="sm">
                    <Link
                      to={approval.reviewTo}
                      aria-label={approval.reviewLabel}
                    >
                      Review
                    </Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {approvals.length > visibleApprovals.length ? (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3 font-label text-label-sm">
              {canReviewReports ? (
                <Link
                  to="/reports/pending"
                  className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Review all reports
                </Link>
              ) : null}
              {canSeeRequests && canDecideRequests ? (
                <Link
                  to="/requests?status=pending"
                  className="rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Review all requests
                </Link>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </SurfaceCard>
  );
}
