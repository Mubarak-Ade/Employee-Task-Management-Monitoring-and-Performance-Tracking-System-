import { MessageSquare } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  Pagination,
} from "@/components/shared/page";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  PaginationMeta,
  PerformanceEvaluation,
} from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";
import { EvaluationCard } from "./EvaluationCard";

export function EmployeeEvaluationsCard({
  evaluations,
  pagination,
  isError,
  error,
  onRetry,
  isLoading,
  isFetching,
  canEvaluateTarget,
  canAuthorEvaluations,
  holderId,
  onEdit,
  onDelete,
  onPageChange,
}: {
  evaluations: PerformanceEvaluation[];
  pagination: PaginationMeta | undefined;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  isLoading: boolean;
  isFetching: boolean;
  canEvaluateTarget: boolean;
  canAuthorEvaluations: boolean;
  holderId: string | undefined;
  onEdit: (evaluation: PerformanceEvaluation) => void;
  onDelete: (evaluation: PerformanceEvaluation) => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Performance Evaluations</CardTitle>
        <CardDescription>
          Independent qualitative ratings recorded by authorized
          evaluators. Owner intervention marks an evaluation recorded by
          a system administrator.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isError ? (
          <ErrorState
            title="Unable to load evaluations"
            message={errorMessage(
              error,
              "Evaluations could not be loaded for this employee.",
            )}
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="flex flex-col gap-3">
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="h-44 animate-pulse rounded-md bg-surface-secondary"
              />
            ))}
          </div>
        ) : evaluations.length === 0 ? (
          <EmptyState
            title="No evaluations yet"
            description={
              canEvaluateTarget
                ? "Use New Evaluation to record qualitative ratings for this employee."
                : "Qualitative evaluations from authorized supervisors will appear here."
            }
            icon={<MessageSquare className="size-5" aria-hidden="true" />}
          />
        ) : (
          <ul className="flex flex-col gap-4">
            {evaluations.map((evaluation) => (
              <EvaluationCard
                key={evaluation.id}
                evaluation={evaluation}
                canManage={
                  canAuthorEvaluations &&
                  holderId === evaluation.evaluatorId
                }
                onEdit={() => onEdit(evaluation)}
                onDelete={() => onDelete(evaluation)}
              />
            ))}
          </ul>
        )}
      </CardContent>
      {pagination && pagination.total > 0 && !isError ? (
        <Pagination
          pagination={pagination}
          onPageChange={onPageChange}
          disabled={isFetching}
          itemLabel="evaluations"
        />
      ) : null}
    </Card>
  );
}
