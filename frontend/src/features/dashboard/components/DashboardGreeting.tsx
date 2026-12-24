import { Link } from "react-router";
import {
  ClipboardCheck,
  Eye,
  FilePlus2,
  Plus,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardGreeting({
  todayLabel,
  roleName,
  scopeLabel,
  greeting,
  userName,
  summaryText,
  canCreate,
  canSubmitReport,
  showApprovals,
  reviewQueueLink,
  approvalsLoading,
  reviewQueueCount,
  canManageEmployees,
}: {
  todayLabel: string;
  roleName: string;
  scopeLabel: string;
  greeting: string;
  userName: string;
  summaryText: string;
  canCreate: boolean;
  canSubmitReport: boolean;
  showApprovals: boolean;
  reviewQueueLink: string;
  approvalsLoading: boolean;
  reviewQueueCount: number;
  canManageEmployees: boolean;
}) {
  return (
    <section
      aria-labelledby="dashboard-greeting"
      className="flex flex-col gap-5 rounded-md border border-border bg-card p-6 shadow-sm"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-label text-label-sm text-secondary-foreground tabular-nums">
            {todayLabel}
          </span>
          <span
            aria-hidden="true"
            className="text-muted-foreground"
          >
            ·
          </span>
          <span className="inline-flex items-center gap-1 rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
            <Eye className="size-3.5" aria-hidden="true" />
            Role View: {roleName} · {scopeLabel}
          </span>
        </div>
        <h1
          id="dashboard-greeting"
          className="font-headline text-headline-lg text-foreground"
        >
          {greeting}, {userName}
        </h1>
        <p className="font-body text-body-sm text-secondary-foreground">
          {summaryText}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <span className="mr-1 font-label text-label-sm text-secondary-foreground">
          Quick actions:
        </span>
        {canCreate ? (
          <Button asChild>
            <Link to="/tasks/new">
              <Plus aria-hidden="true" />
              Create Task
            </Link>
          </Button>
        ) : null}
        {canSubmitReport ? (
          <Button asChild variant={canCreate ? "secondary" : "primary"}>
            <Link to="/reports/new">
              <FilePlus2 aria-hidden="true" />
              Submit Daily Report
            </Link>
          </Button>
        ) : null}
        {showApprovals ? (
          <Button asChild variant="secondary">
            <Link to={reviewQueueLink}>
              <ClipboardCheck aria-hidden="true" />
              {approvalsLoading
                ? "Review Pending"
                : `Review Pending (${reviewQueueCount})`}
            </Link>
          </Button>
        ) : null}
        {canManageEmployees ? (
          <Button asChild variant="secondary">
            <Link to="/employees/new">
              <UserPlus aria-hidden="true" />
              Add Employee
            </Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}
