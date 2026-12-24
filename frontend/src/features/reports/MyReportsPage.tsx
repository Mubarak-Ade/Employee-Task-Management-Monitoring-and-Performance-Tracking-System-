import { Link, Navigate, useSearchParams } from "react-router";
import { FileText, Plus, X } from "lucide-react";
import { DataTable } from "@/components/shared/data-table";
import {
  ErrorState,
  PageContainer,
  PageHeader,
  Pagination,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { MyReportsFilterSection } from "@/features/reports/components/MyReportsFilterSection";
import { MyReportsKpiSection } from "@/features/reports/components/MyReportsKpiSection";
import { MyReportsMobileView } from "@/features/reports/components/MyReportsMobileView";
import { getMyReportColumns } from "@/features/reports/columns";
import {
  MY_REPORT_COUNT_STATUSES,
  useMyReportCountQueries,
  useMyReportsQuery,
} from "@/features/reports/queries";
import { useMediaQuery, usePageTitle } from "@/hooks";
import type { DailyReportStatus } from "@/lib/api/types";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage, toDateInputValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const REPORT_STATUS_VALUES: readonly DailyReportStatus[] = [
  "draft",
  "submitted",
  "approved",
  "changes_requested",
  "rejected",
];

type ReportStatusTabValue = DailyReportStatus | "all";

const REPORT_STATUS_TABS: Array<{
  value: ReportStatusTabValue;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "submitted", label: "Pending Review" },
  { value: "approved", label: "Approved" },
  { value: "changes_requested", label: "Changes Requested" },
  { value: "rejected", label: "Rejected" },
];

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseReportStatus(value: string | null): ReportStatusTabValue {
  return value && REPORT_STATUS_VALUES.includes(value as DailyReportStatus)
    ? (value as DailyReportStatus)
    : "all";
}

function parseReportDate(value: string | null): string {
  return value && ISO_DATE_PATTERN.test(value) ? value : "";
}

export function MyReportsPage() {
  usePageTitle("My Reports");
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const canSubmit = permissions.includes(PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const isMobile = useMediaQuery("(max-width: 1023px)");

  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const activeTab = parseReportStatus(searchParams.get("status"));
  const statusFilter = activeTab === "all" ? "" : activeTab;
  const reportDate = parseReportDate(searchParams.get("reportDate"));
  const today = toDateInputValue();

  const params = {
    page,
    limit: 20,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(reportDate
      ? { reportDateFrom: reportDate, reportDateTo: reportDate }
      : {}),
  };

  const query = useMyReportsQuery(params, canSubmit);
  const countQueries = useMyReportCountQueries(canSubmit);

  if (!canSubmit) {
    return <Navigate to="/403" replace />;
  }

  const countFor = (status?: DailyReportStatus): number | null => {
    const index = MY_REPORT_COUNT_STATUSES.indexOf(status);
    const result = index >= 0 ? countQueries[index] : undefined;
    return result?.data?.pagination.total ?? null;
  };

  const totalCount = countFor(undefined);
  const draftCount = countFor("draft");
  const submittedCount = countFor("submitted");
  const changesRequestedCount = countFor("changes_requested");
  const countsLoading = countQueries.some((result) => result.isLoading);
  const countsError = countQueries.some((result) => result.isError);

  const rows = query.data?.items ?? [];
  const filteredTotal = query.data?.pagination.total ?? 0;
  const hasFilters = Boolean(statusFilter || reportDate);

  const kpis = [
    {
      label: "Total Reports",
      value: totalCount,
      helper: "All daily reports",
      tone: "default" as const,
    },
    {
      label: "Drafts",
      value: draftCount,
      helper: "Ready to complete",
      tone: "primary" as const,
    },
    {
      label: "Changes Requested",
      value: changesRequestedCount,
      helper: "Needs your attention",
      tone: "danger" as const,
    },
    {
      label: "Pending Review",
      value: submittedCount,
      helper: "Awaiting supervisor review",
      tone: "warning" as const,
    },
  ];

  const updateFilter = (next: { status?: string; reportDate?: string }) => {
    setSearchParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (next.status !== undefined) {
        if (next.status) updated.set("status", next.status);
        else updated.delete("status");
      }
      if (next.reportDate !== undefined) {
        if (next.reportDate) updated.set("reportDate", next.reportDate);
        else updated.delete("reportDate");
      }
      updated.set("page", "1");
      return updated;
    });
  };

  const handleStatusChange = (value: string) => {
    if (!REPORT_STATUS_TABS.some((tab) => tab.value === value)) return;
    updateFilter({ status: value === "all" ? "" : value });
  };

  const updatePage = (nextPage: number) => {
    setSearchParams((previous) => {
      const updated = new URLSearchParams(previous);
      if (nextPage > 1) updated.set("page", String(nextPage));
      else updated.delete("page");
      return updated;
    });
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const tabLabel = (tab: { value: ReportStatusTabValue; label: string }) => {
    const count =
      tab.value === "all" ? totalCount : countFor(tab.value);
    return count === null ? tab.label : `${tab.label} (${count})`;
  };

  const statusTabs = REPORT_STATUS_TABS.map((tab) => ({
    value: tab.value,
    label: tabLabel(tab),
  }));

  const emptyTitle = hasFilters
    ? "No reports match these filters"
    : "You have not created any daily reports yet";
  const emptyDescription = hasFilters
    ? "Adjust the status tab or reporting date, or reset the filters."
    : "Create a daily report to record accomplishments, challenges and assignment activity.";
  const emptyIcon = <FileText className="size-5" aria-hidden="true" />;
  const emptyAction = hasFilters ? (
    <Button variant="secondary" size="sm" onClick={clearFilters}>
      Clear filters
    </Button>
  ) : (
    <Button asChild size="sm">
      <Link to="/reports/new">
        <Plus aria-hidden="true" />
        Create New Report
      </Link>
    </Button>
  );

  const columns = getMyReportColumns({
    canSubmit,
    currentUserId: user?.id,
  });

  return (
    <PageContainer>
      <PageHeader
        title="My Reports"
        description="Track your submitted daily activity reports, resume drafts, and address returned reports with reviewer feedback."
        actions={
          <Button asChild>
            <Link to="/reports/new">
              <Plus aria-hidden="true" />
              Create New Report
            </Link>
          </Button>
        }
      />

      <MyReportsKpiSection
        kpis={kpis}
        countsLoading={countsLoading}
        countsError={countsError}
      />

      <Tabs
        value={activeTab}
        onValueChange={handleStatusChange}
        className="flex flex-col gap-6"
      >
        <MyReportsFilterSection
          activeTab={activeTab}
          statusTabs={statusTabs}
          reportDate={reportDate}
          today={today}
          onStatusChange={handleStatusChange}
          onReportDateChange={(value) => updateFilter({ reportDate: value })}
        />

        <TabsContent
          value={activeTab}
          className="mt-0 flex flex-col gap-4 focus-visible:outline-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className="font-body text-body-sm tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {query.isLoading
                ? "Loading your reports..."
                : query.isError
                  ? "Unable to load your reports."
                  : `${filteredTotal} daily report${filteredTotal === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
            </p>
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
              >
                <X aria-hidden="true" />
                Reset Filters
              </Button>
            ) : null}
          </div>

          {query.isError ? (
            <ErrorState
              title="Unable to load your reports"
              message={errorMessage(
                query.error,
                "Your daily reports could not be loaded.",
              )}
              onRetry={() => void query.refetch()}
            />
          ) : isMobile ? (
            <MyReportsMobileView
              reports={rows}
              isLoading={query.isLoading}
              canSubmit={canSubmit}
              currentUserId={user?.id}
              emptyTitle={emptyTitle}
              emptyDescription={emptyDescription}
              emptyIcon={emptyIcon}
              emptyAction={emptyAction}
              pagination={query.data?.pagination}
              onPageChange={updatePage}
            />
          ) : (
            <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
              <DataTable
                columns={columns}
                data={rows}
                getRowId={(report) => report.id}
                loading={query.isLoading}
                caption="My daily reports"
                minWidthClass="min-w-[960px]"
                emptyTitle={emptyTitle}
                emptyDescription={emptyDescription}
                emptyIcon={emptyIcon}
                emptyAction={emptyAction}
                footer={
                  query.data && query.data.items.length > 0 ? (
                    <Pagination
                      pagination={query.data.pagination}
                      itemLabel="daily reports"
                      onPageChange={updatePage}
                    />
                  ) : null
                }
              />
            </section>
          )}
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
