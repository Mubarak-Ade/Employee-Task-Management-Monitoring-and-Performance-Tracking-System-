import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

export function DepartmentsFilters({
  searchInput,
  onSearchInputChange,
  statusParam,
  hasFilters,
  isLoading,
  isError,
  total,
  onUpdateParam,
  onClearFilters,
}: {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  statusParam: string;
  hasFilters: boolean;
  isLoading: boolean;
  isError: boolean;
  total: number;
  onUpdateParam: (key: string, value: string) => void;
  onClearFilters: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="department-search" className="sr-only">
            Search departments
          </label>
          <Input
            id="department-search"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search by department name or code…"
            className="pl-9"
          />
        </div>
        <div>
          <label htmlFor="department-status-filter" className="sr-only">
            Filter by status
          </label>
          <Select
            id="department-status-filter"
            value={statusParam}
            onChange={(event) => onUpdateParam("status", event.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
        <div className="flex items-center justify-end">
          {hasFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClearFilters}>
              <X aria-hidden="true" />
              Reset filters
            </Button>
          ) : null}
        </div>
      </div>
      <p className="font-body text-body-sm text-muted-foreground" aria-live="polite">
        {isLoading
          ? "Loading departments…"
          : isError
            ? "Unable to load departments."
            : `${total} department${total === 1 ? "" : "s"} found.`}
      </p>
    </section>
  );
}
