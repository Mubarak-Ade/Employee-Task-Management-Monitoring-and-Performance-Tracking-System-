import { Link } from "react-router";
import { DetailGrid } from "@/components/shared/page";
import { StatusBadge } from "@/components/shared/status-badge";
import { Avatar, Card, CardContent } from "@/components/ui/card";
import type {
  DailyReportDetail,
  DailyReportVersion,
} from "@/lib/api/types";
import {
  formatDate,
  formatDateTime,
  fullName,
  initials,
} from "@/lib/utils";

export function DailyReportDetailOverviewCard({
  report,
  latest,
  versions,
  employeeLink,
}: {
  report: DailyReportDetail;
  latest: DailyReportVersion | null;
  versions: DailyReportVersion[];
  employeeLink: string | null;
}) {
  return (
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
  );
}
