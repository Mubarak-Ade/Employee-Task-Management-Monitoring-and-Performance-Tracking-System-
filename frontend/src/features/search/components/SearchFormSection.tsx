import type { FormEventHandler } from "react";
import { Search, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function SearchFormSection({
  searchInput,
  onSearchInputChange,
  onSubmit,
  onClearSearch,
  queryParam,
  hasAnyModule,
  searchedModules,
}: {
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClearSearch: () => void;
  queryParam: string;
  hasAnyModule: boolean;
  searchedModules: string[];
}) {
  return (
    <section className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <form role="search" onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="global-search-page-input" className="sr-only">
            Search employees, tasks and departments
          </label>
          <Input
            id="global-search-page-input"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder="Search by name, email, task title, reference or department…"
            leadingIcon={<Search aria-hidden="true" />}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!hasAnyModule}>
            <Search aria-hidden="true" />
            Search
          </Button>
          {searchInput || queryParam ? (
            <Button type="button" variant="ghost" onClick={onClearSearch}>
              <X aria-hidden="true" />
              Clear
            </Button>
          ) : null}
        </div>
      </form>
      {hasAnyModule ? (
        <div className="flex flex-wrap items-center gap-2 font-body text-label-sm text-muted-foreground">
          <span>Searched modules:</span>
          {searchedModules.map((label) => (
            <Badge key={label} variant="info">
              {label}
            </Badge>
          ))}
          <span className="basis-full sm:basis-auto">
            Reports, requests and notifications are not indexed by global
            search; use their dedicated pages and filters.
          </span>
        </div>
      ) : (
        <Alert variant="warning" title="No searchable modules available">
          Your role does not include access to employees, tasks or
          departments, so there is nothing to search.
        </Alert>
      )}
    </section>
  );
}
