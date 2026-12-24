import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { STATUS_OPTIONS } from "@/features/requests/helpers";
import type { ReassignmentStatus } from "@/lib/api/types";

export function RequestFilters({
  statusParam,
  hasFilters,
  isLoading,
  isError,
  total,
  onStatusChange,
  onClearFilters,
}: {
  statusParam: ReassignmentStatus | "";
  hasFilters: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
  onStatusChange: (value: string) => void;
  onClearFilters: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="request-status-filter"
            className="font-label text-label-sm text-muted-foreground"
          >
            Status
          </label>
          <Select
            id="request-status-filter"
            value={statusParam}
            onChange={(event) => onStatusChange(event.target.value)}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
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
          ? "Loading reassignment requests…"
          : isError
            ? "Unable to load reassignment requests."
            : `${total} request${total === 1 ? "" : "s"} found${hasFilters ? " with current filters" : ""}.`}
      </p>
    </section>
  );
}
