import { Link } from "react-router";
import { ArrowRight, Building2, UserRound } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  AnalyticsScope,
  DepartmentRecord,
  PaginatedResult,
} from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";
import { analyticsLink, type PeriodQueryParams } from "../helpers";

export function OverviewComparisonsCard({
  scope,
  periodParams,
  ownEmployeeId,
  departments,
  departmentsLoading,
  departmentsError,
  departmentsIsError,
  onRetryDepartments,
}: {
  scope: AnalyticsScope;
  periodParams: PeriodQueryParams;
  ownEmployeeId: string | null;
  departments: PaginatedResult<DepartmentRecord> | undefined;
  departmentsLoading: boolean;
  departmentsError: unknown;
  departmentsIsError: boolean;
  onRetryDepartments: () => void;
}) {
  return (
    <Card className="lg:col-span-2">
      {scope.type === "company" ? (
        <>
          <CardHeader>
            <CardTitle>Department Comparisons</CardTitle>
            <CardDescription>
              Select a department to review aggregate department
              metrics and per-employee performance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {departmentsLoading ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-12 animate-pulse rounded-sm bg-surface-secondary"
                  />
                ))}
              </div>
            ) : departmentsIsError ? (
              <ErrorState
                title="Unable to load departments"
                message={errorMessage(
                  departmentsError,
                  "Departments could not be loaded.",
                )}
                onRetry={onRetryDepartments}
              />
            ) : (departments?.items.length ?? 0) === 0 ? (
              <EmptyState
                title="No departments available"
                description="Departments will appear here once they are created."
                icon={
                  <Building2
                    className="size-5"
                    aria-hidden="true"
                  />
                }
              />
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(departments?.items ?? []).map(
                  (department) => (
                    <li key={department.id}>
                      <Link
                        to={analyticsLink(
                          `/analytics/departments/${department.id}`,
                          periodParams,
                        )}
                        className="flex items-center justify-between gap-3 rounded-sm border border-border bg-surface-secondary/40 px-3 py-2.5 transition-colors hover:border-primary/40 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-label text-label-md text-foreground">
                            {department.name}
                          </span>
                          <span className="block truncate font-body text-label-sm text-muted-foreground">
                            {department.code}
                          </span>
                        </span>
                        <ArrowRight
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            )}
            {!departmentsLoading &&
            !departmentsIsError ? (
              <div className="mt-4">
                <Button asChild variant="secondary" size="sm">
                  <Link
                    to={analyticsLink(
                      "/analytics/departments",
                      periodParams,
                    )}
                  >
                    <Building2 aria-hidden="true" />
                    View All Departments
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </>
      ) : scope.type === "department" ? (
        <>
          <CardHeader>
            <CardTitle>Department Comparisons</CardTitle>
            <CardDescription>
              {scope.departmentId
                ? "Drill into employee-level metrics for your department."
                : "Your account is not assigned to a department, so department analytics are unavailable."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {scope.departmentId ? (
              <Button asChild variant="secondary">
                <Link
                  to={analyticsLink(
                    `/analytics/departments/${scope.departmentId}`,
                    periodParams,
                  )}
                >
                  <Building2 aria-hidden="true" />
                  Open Department Analytics
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <p className="font-body text-body-sm text-muted-foreground">
                Ask an administrator to assign your account to a
                department to view department analytics.
              </p>
            )}
          </CardContent>
        </>
      ) : (
        <>
          <CardHeader>
            <CardTitle>Your Performance Detail</CardTitle>
            <CardDescription>
              Open your individual employee analytics for objective
              metrics and supervisor evaluations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ownEmployeeId ? (
              <Button asChild variant="secondary">
                <Link
                  to={analyticsLink(
                    `/analytics/employees/${ownEmployeeId}`,
                    periodParams,
                  )}
                >
                  <UserRound aria-hidden="true" />
                  Open Employee Analytics
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <p className="font-body text-body-sm text-muted-foreground">
                No employee record is linked to your account.
              </p>
            )}
          </CardContent>
        </>
      )}
    </Card>
  );
}
