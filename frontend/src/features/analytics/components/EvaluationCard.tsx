import { Pencil, ShieldAlert, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PerformanceEvaluation } from "@/lib/api/types";
import { formatDateTime, fullName, roleLabel } from "@/lib/utils";
import {
  EVALUATION_RATING_FIELDS,
  formatPeriodRange,
  ratingLabel,
} from "../helpers";

export function EvaluationCard({
  evaluation,
  canManage,
  onEdit,
  onDelete,
}: {
  evaluation: PerformanceEvaluation;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const periodLabel = formatPeriodRange(
    evaluation.periodStart,
    evaluation.periodEnd,
  );

  return (
    <li className="flex flex-col gap-4 rounded-md border border-border bg-surface-secondary/30 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-headline text-headline-sm text-foreground">
              {periodLabel}
            </h3>
            {evaluation.ownerIntervention ? (
              <Badge variant="warning">
                <ShieldAlert className="size-3" aria-hidden="true" />
                Owner intervention
              </Badge>
            ) : null}
          </div>
          <p className="font-body text-label-sm text-muted-foreground">
            Evaluated by {fullName(evaluation.evaluator)} ·{" "}
            {roleLabel(evaluation.evaluator.role)} · Updated{" "}
            {formatDateTime(evaluation.updatedAt)}
          </p>
        </div>
        {canManage ? (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Edit evaluation for ${periodLabel}`}
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <Button
              type="button"
              variant="danger-outline"
              size="sm"
              aria-label={`Delete evaluation for ${periodLabel}`}
              onClick={onDelete}
            >
              <Trash2 aria-hidden="true" />
              Delete
            </Button>
          </div>
        ) : null}
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {EVALUATION_RATING_FIELDS.map((field) => {
          const rating = evaluation[field.name];
          return (
            <div
              key={field.name}
              className="flex flex-col gap-1 rounded-sm border border-border bg-card p-3"
            >
              <dt className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
                {field.label}
              </dt>
              <dd className="flex flex-wrap items-baseline gap-2">
                <span className="font-headline text-headline-md tabular-nums text-foreground">
                  {rating} / 5
                </span>
                <span className="font-body text-body-sm text-secondary-foreground">
                  {ratingLabel(rating)}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="flex flex-col gap-1">
        <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
          Comments
        </span>
        <p className="whitespace-pre-wrap break-words font-body text-body-sm text-foreground">
          {evaluation.comments ?? "No comments provided."}
        </p>
      </div>
    </li>
  );
}
