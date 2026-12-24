import { Link } from "react-router";
import {
  ArrowRight,
  ClipboardList,
  Clock,
  FilePlus2,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface OverviewQuickActionsCardProps {
  canSubmit: boolean;
  canReview: boolean;
}

export function OverviewQuickActionsCard({
  canSubmit,
  canReview,
}: OverviewQuickActionsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick Actions</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {canSubmit ? (
          <Button asChild className="justify-between">
            <Link to="/reports/new">
              <span className="flex items-center gap-2">
                <FilePlus2 aria-hidden="true" />
                New Daily Report
              </span>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        <Button asChild variant="secondary" className="justify-between">
          <Link to="/reports/all">
            <span className="flex items-center gap-2">
              <FileText aria-hidden="true" />
              All Activity Reports
            </span>
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        {canReview ? (
          <Button asChild variant="secondary" className="justify-between">
            <Link to="/reports/pending">
              <span className="flex items-center gap-2">
                <Clock aria-hidden="true" />
                Pending Reviews
              </span>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        {canSubmit ? (
          <Button asChild variant="secondary" className="justify-between">
            <Link to="/reports/my">
              <span className="flex items-center gap-2">
                <ClipboardList aria-hidden="true" />
                My Reports
              </span>
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
