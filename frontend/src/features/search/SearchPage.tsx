import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Search, SearchX } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { DepartmentSearchResults } from "@/features/search/components/DepartmentSearchResults";
import { EmployeeSearchResults } from "@/features/search/components/EmployeeSearchResults";
import { SearchFormSection } from "@/features/search/components/SearchFormSection";
import { TaskSearchResults } from "@/features/search/components/TaskSearchResults";
import { useGlobalSearchQuery } from "@/features/search/queries";
import { useDebouncedValue, usePageTitle } from "@/hooks";
import {
  canViewDepartments,
  canViewEmployees,
  canViewTasks,
  type PermissionHolder,
} from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function SearchPage() {
  usePageTitle("Global Search");
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const permissions = useAuthStore((state) => state.permissions);
  const holder: PermissionHolder = useMemo(
    () => ({
      id: user?.id ?? "",
      role: user?.role ?? "",
      departmentId: user?.departmentId ?? null,
      permissions,
    }),
    [user, permissions],
  );

  const queryParam = searchParams.get("q") ?? "";
  const [searchInput, setSearchInput] = useState(queryParam);
  const debouncedInput = useDebouncedValue(searchInput.trim(), 400);

  useEffect(() => {
    setSearchInput(queryParam);
  }, [queryParam]);

  const updateQuery = (value: string, replace = false) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set("q", value);
        else next.delete("q");
        return next;
      },
      { replace },
    );
  };

  useEffect(() => {
    const trimmedInput = searchInput.trim();
    // Ignore debounced updates left over from the previous query while the
    // input is being synchronized with an external URL change (e.g. topbar).
    if (trimmedInput !== debouncedInput) return;
    if (debouncedInput === queryParam) return;
    updateQuery(debouncedInput, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedInput, queryParam, searchInput]);

  const flags = useMemo(
    () => ({
      employees: canViewEmployees(holder),
      tasks: canViewTasks(holder),
      departments: canViewDepartments(holder),
    }),
    [holder],
  );

  const searchedModules = [
    flags.employees ? "Employees" : null,
    flags.tasks ? "Tasks" : null,
    flags.departments ? "Departments" : null,
  ].filter((label): label is string => label !== null);

  const query = useGlobalSearchQuery(queryParam, flags);

  const results = query.data;
  const totalResults = results
    ? results.employees.total + results.tasks.total + results.departments.total
    : 0;
  const hasAnyModule = searchedModules.length > 0;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateQuery(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput("");
    updateQuery("");
  };

  return (
    <PageContainer>
      <PageHeader
        title="Global Search"
        description="Search employees, tasks and departments across the parts of the workspace you can access."
      />

      <SearchFormSection
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSubmit={handleSubmit}
        onClearSearch={clearSearch}
        queryParam={queryParam}
        hasAnyModule={hasAnyModule}
        searchedModules={searchedModules}
      />

      {!queryParam && hasAnyModule ? (
        <section className="rounded-md border border-border bg-card shadow-sm">
          <EmptyState
            title="Start searching your workspace"
            description={`Enter a name, email, task title or department in the box above. Only ${searchedModules
              .join(", ")
              .toLowerCase()} are searched, within your permitted scope.`}
            icon={<Search className="size-5" aria-hidden="true" />}
          />
        </section>
      ) : null}

      {queryParam && hasAnyModule && query.isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-4"
        >
          <span className="sr-only">Searching…</span>
          {Array.from({ length: 2 }).map((_, index) => (
            <div
              key={index}
              className="h-40 animate-pulse rounded-md border border-border bg-card"
            />
          ))}
        </div>
      ) : null}

      {queryParam && hasAnyModule && query.isError ? (
        <ErrorState
          title="Search could not be completed"
          message={errorMessage(
            query.error,
            "The search request failed. Please try again.",
          )}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {queryParam && hasAnyModule && results && !query.isLoading ? (
        totalResults === 0 ? (
          <section className="rounded-md border border-border bg-card shadow-sm">
            <EmptyState
              title={`No results for “${results.query}”`}
              description={`No matching records were found in your visible scope for ${searchedModules
                .join(", ")
                .toLowerCase()}. Try a different spelling or a shorter search term.`}
              icon={<SearchX className="size-5" aria-hidden="true" />}
              action={
                <Button variant="secondary" size="sm" onClick={clearSearch}>
                  Clear search
                </Button>
              }
            />
          </section>
        ) : (
          <>
            <p
              className="font-body text-body-sm text-muted-foreground"
              aria-live="polite"
            >
              {totalResults} result{totalResults === 1 ? "" : "s"} found for{" "}
              <span className="font-medium text-foreground">
                “{results.query}”
              </span>{" "}
              in your visible scope.
            </p>

            <div className="flex flex-col gap-6">
              {flags.employees ? (
                <EmployeeSearchResults
                  items={results.employees.items}
                  total={results.employees.total}
                  query={results.query}
                  holder={holder}
                />
              ) : null}

              {flags.tasks ? (
                <TaskSearchResults
                  items={results.tasks.items}
                  total={results.tasks.total}
                  query={results.query}
                  holder={holder}
                />
              ) : null}

              {flags.departments ? (
                <DepartmentSearchResults
                  items={results.departments.items}
                  total={results.departments.total}
                  query={results.query}
                />
              ) : null}
            </div>
          </>
        )
      ) : null}
    </PageContainer>
  );
}
