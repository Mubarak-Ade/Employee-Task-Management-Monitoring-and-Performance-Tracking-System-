import { Bell, BellRing } from "lucide-react";
import { SummaryCard } from "@/components/shared/page";

export function NotificationSummaryCards({
  isLoading,
  unreadCount,
  total,
  hasFilters,
}: {
  isLoading: boolean;
  unreadCount: number;
  total: number;
  hasFilters: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <SummaryCard
        label="Unread"
        value={unreadCount}
        helper="Need attention"
        icon={<BellRing aria-hidden="true" />}
        tone="warning"
        loading={isLoading}
      />
      <SummaryCard
        label="Matching Notifications"
        value={total}
        helper={hasFilters ? "With current filters" : "All notifications"}
        icon={<Bell aria-hidden="true" />}
        tone="info"
        loading={isLoading}
      />
    </div>
  );
}
