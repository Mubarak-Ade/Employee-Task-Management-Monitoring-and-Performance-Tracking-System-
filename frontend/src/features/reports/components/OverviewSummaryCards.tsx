import { Clock, FileText, ShieldCheck } from "lucide-react";
import { SummaryCard } from "@/components/shared/page";

interface OverviewSummaryCardsProps {
  canSubmit: boolean;
  canReview: boolean;
  total: number;
  drafts: number;
  pending: number;
  totalLoading: boolean;
  draftsLoading: boolean;
  pendingLoading: boolean;
  scopeLabel: string;
  scopeDescription: string;
}

export function OverviewSummaryCards({
  canSubmit,
  canReview,
  total,
  drafts,
  pending,
  totalLoading,
  draftsLoading,
  pendingLoading,
  scopeLabel,
  scopeDescription,
}: OverviewSummaryCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard
        label="Visible Reports"
        value={total}
        helper={scopeLabel}
        icon={<FileText aria-hidden="true" />}
        loading={totalLoading}
      />
      <SummaryCard
        label="Report Scope"
        value={scopeLabel}
        helper={scopeDescription}
        icon={<ShieldCheck aria-hidden="true" />}
        tone="info"
      />
      {canSubmit ? (
        <SummaryCard
          label="My Drafts"
          value={drafts}
          helper="Not yet submitted"
          icon={<FileText aria-hidden="true" />}
          tone="warning"
          loading={draftsLoading}
        />
      ) : null}
      {canReview ? (
        <SummaryCard
          label="Pending Reviews"
          value={pending}
          helper="Submitted reports awaiting decision"
          icon={<Clock aria-hidden="true" />}
          tone="warning"
          loading={pendingLoading}
        />
      ) : null}
    </div>
  );
}
