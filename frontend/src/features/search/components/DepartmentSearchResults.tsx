import { Link } from "react-router";
import { Building2 } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { ResultSection } from "@/features/search/components/ResultSection";
import type { DepartmentRecord } from "@/lib/api/types";
import { truncate } from "@/lib/utils";

export function DepartmentSearchResults({
  items,
  total,
  query,
}: {
  items: DepartmentRecord[];
  total: number;
  query: string;
}) {
  return (
    <ResultSection
      title="Departments"
      icon={<Building2 aria-hidden="true" />}
      total={total}
      seeAllPath={`/departments?search=${encodeURIComponent(query)}`}
      isEmpty={items.length === 0}
    >
      <ul className="divide-y divide-border">
        {items.map((department) => (
          <li
            key={department.id}
            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary-tint font-label text-label-sm text-primary">
                {department.code.slice(0, 3)}
              </span>
              <div className="min-w-0">
                <Link
                  to={`/departments/${department.id}`}
                  className="block truncate font-label text-label-md text-foreground hover:text-primary hover:underline"
                >
                  {department.name}
                </Link>
                <span className="block truncate font-body text-label-sm text-muted-foreground">
                  {department.description
                    ? truncate(department.description, 100)
                    : department.code}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge variant="neutral">{department.code}</Badge>
              <StatusBadge
                kind="attendance"
                value={department.isActive ? "active" : "inactive"}
              />
            </div>
          </li>
        ))}
      </ul>
    </ResultSection>
  );
}
