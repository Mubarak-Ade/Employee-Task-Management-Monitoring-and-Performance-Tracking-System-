import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PaginationMeta } from "@/lib/api/types";

export interface PaginationProps {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  itemLabel?: string;
}

export function Pagination({
  pagination,
  onPageChange,
  disabled = false,
  itemLabel = "results",
}: PaginationProps) {
  const { page, limit, total, totalPages } = pagination;
  const safeTotalPages = Math.max(1, totalPages);
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pages: number[] = [];
  const first = Math.max(1, page - 1);
  const last = Math.min(safeTotalPages, page + 1);
  for (let current = first; current <= last; current += 1) pages.push(current);
  if (!pages.includes(1)) pages.unshift(1);
  if (!pages.includes(safeTotalPages)) pages.push(safeTotalPages);
  pages.sort((a, b) => a - b);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
    >
      <p className="font-body text-body-sm text-muted-foreground tabular-nums">
        Showing <span className="font-medium text-foreground">{start}</span>–
        <span className="font-medium text-foreground">{end}</span> of{" "}
        <span className="font-medium text-foreground">{total}</span> {itemLabel}
      </p>
      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Previous page"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        {pages.map((pageNumber, index) => {
          const previous = pages[index - 1];
          const showEllipsis = previous !== undefined && pageNumber - previous > 1;
          return (
            <span key={pageNumber} className="inline-flex items-center gap-1">
              {showEllipsis ? <span className="px-1 text-muted-foreground">…</span> : null}
              <Button
                variant={pageNumber === page ? "primary" : "ghost"}
                size="sm"
                className="min-w-8 px-2 tabular-nums"
                aria-current={pageNumber === page ? "page" : undefined}
                aria-label={`Page ${pageNumber}`}
                disabled={disabled}
                onClick={() => onPageChange(pageNumber)}
              >
                {pageNumber}
              </Button>
            </span>
          );
        })}
        <Button
          variant="secondary"
          size="icon-sm"
          aria-label="Next page"
          disabled={disabled || page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
