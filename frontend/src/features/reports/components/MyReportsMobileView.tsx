import type { ReactNode } from "react";
import { EmptyState, Pagination } from "@/components/shared/page";
import { MyReportMobileCard } from "@/features/reports/components/MyReportMobileCard";
import type { DailyReportListItem, PaginatedResult } from "@/lib/api/types";

interface MyReportsMobileViewProps {
  reports: DailyReportListItem[];
  isLoading: boolean;
  canSubmit: boolean;
  currentUserId: string | undefined;
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon: ReactNode;
  emptyAction: ReactNode;
  pagination: PaginatedResult<DailyReportListItem>["pagination"] | undefined;
  onPageChange: (page: number) => void;
}

export function MyReportsMobileView({
  reports,
  isLoading,
  canSubmit,
  currentUserId,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  emptyAction,
  pagination,
  onPageChange,
}: MyReportsMobileViewProps) {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading your reports"
        className="flex flex-col gap-4"
      >
        <span className="sr-only">Loading your reports...</span>
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-48 animate-pulse rounded-md border border-border bg-card"
          />
        ))}
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card shadow-sm">
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          icon={emptyIcon}
          action={emptyAction}
        />
      </div>
    );
  }

  return (
    <>
      <section
        aria-label="My daily reports"
        className="flex flex-col gap-4"
      >
        {reports.map((report) => (
          <MyReportMobileCard
            key={report.id}
            report={report}
            canSubmit={canSubmit}
            currentUserId={currentUserId}
          />
        ))}
      </section>
      {pagination ? (
        <div className="overflow-hidden rounded-md border border-border bg-card shadow-sm [&>nav]:border-t-0">
          <Pagination
            pagination={pagination}
            itemLabel="daily reports"
            onPageChange={onPageChange}
          />
        </div>
      ) : null}
    </>
  );
}
