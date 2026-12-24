import { Search } from "lucide-react";

export function GlobalSearchForm({
  searchText,
  onSearchChange,
  onSubmit,
}: {
  searchText: string;
  onSearchChange: (value: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form role="search" onSubmit={onSubmit} className="relative w-full max-w-md">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <label htmlFor="global-search" className="sr-only">
        Global search
      </label>
      <input
        id="global-search"
        type="search"
        value={searchText}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder="Search employees, tasks, departments..."
        className="h-9 w-full rounded border border-border bg-surface-secondary py-2 pl-9 pr-3 font-body text-body-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/25"
      />
    </form>
  );
}
