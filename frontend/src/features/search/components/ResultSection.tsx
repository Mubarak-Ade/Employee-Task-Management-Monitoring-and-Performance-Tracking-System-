import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const SEARCH_PAGE_LIMIT = 5;

export function ResultSection({
  title,
  icon,
  total,
  seeAllPath,
  children,
  isEmpty,
}: {
  title: string;
  icon: React.ReactNode;
  total: number;
  seeAllPath: string;
  children: React.ReactNode;
  isEmpty: boolean;
}) {
  return (
    <section className="overflow-hidden rounded-md border border-border bg-card shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-sm bg-primary-tint text-primary [&_svg]:size-4">
            {icon}
          </span>
          <h2 className="font-headline text-headline-sm text-foreground">
            {title}
          </h2>
          <Badge variant="neutral" className="tabular-nums">
            {total}
          </Badge>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={seeAllPath}>
            Open {title}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </header>
      {isEmpty ? (
        <p className="px-4 py-6 text-center font-body text-body-sm text-muted-foreground sm:px-5">
          No matching {title.toLowerCase()} found in your visible scope.
        </p>
      ) : (
        <div>{children}</div>
      )}
      {total > SEARCH_PAGE_LIMIT ? (
        <p className="border-t border-border px-4 py-2.5 font-body text-label-sm text-muted-foreground sm:px-5">
          Showing the first {SEARCH_PAGE_LIMIT} of {total} matches. Open{" "}
          {title} to view all results.
        </p>
      ) : null}
    </section>
  );
}
