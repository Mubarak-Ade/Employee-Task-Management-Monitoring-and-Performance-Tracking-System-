import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { NOTIFICATION_TYPES, notificationTypeLabel } from "@/features/notifications/helpers";
import type { NotificationStatusFilter } from "@/features/notifications/api";

export function NotificationFilters({
  statusParam,
  typeParam,
  hasFilters,
  isLoading,
  isError,
  total,
  onUpdateParam,
  onClearFilters,
}: {
  statusParam: NotificationStatusFilter;
  typeParam: string;
  hasFilters: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
  onUpdateParam: (key: string, value: string) => void;
  onClearFilters: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="notification-status-filter"
            className="font-label text-label-sm text-muted-foreground"
          >
            Status
          </label>
          <Select
            id="notification-status-filter"
            value={statusParam}
            onChange={(event) =>
              onUpdateParam(
                "status",
                event.target.value === "all" ? "" : event.target.value,
              )
            }
          >
            <option value="all">All</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label
            htmlFor="notification-type-filter"
            className="font-label text-label-sm text-muted-foreground"
          >
            Type
          </label>
          <Select
            id="notification-type-filter"
            value={typeParam}
            onChange={(event) => onUpdateParam("type", event.target.value)}
          >
            <option value="">All types</option>
            {NOTIFICATION_TYPES.map((type) => (
              <option key={type} value={type}>
                {notificationTypeLabel(type)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end">
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
            >
              <X aria-hidden="true" />
              Reset filters
            </Button>
          ) : null}
        </div>
      </div>
      <p
        className="font-body text-body-sm text-muted-foreground"
        aria-live="polite"
      >
        {isLoading
          ? "Loading notifications…"
          : isError
            ? "Unable to load notifications."
            : `${total} notification${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
      </p>
    </section>
  );
}
