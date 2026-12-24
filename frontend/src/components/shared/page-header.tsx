import type * as React from "react";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  /** Shows a leading back arrow before the first breadcrumb, matching Stitch detail screens. */
  breadcrumbsBack?: boolean;
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  breadcrumbsBack = false,
}: PageHeaderProps) {
  return (
    <section className="flex flex-col gap-4">
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-label-md text-muted-foreground"
        >
          {breadcrumbs.map((crumb, index) => (
            <span key={`${crumb.label}-${index}`} className="inline-flex items-center gap-2">
              {index === 0 && breadcrumbsBack ? (
                <ArrowLeft className="size-4 text-muted-foreground" aria-hidden="true" />
              ) : null}
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="font-label text-label-md text-secondary-foreground transition-colors hover:text-primary"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  className="font-label text-label-md text-foreground"
                  aria-current="page"
                >
                  {crumb.label}
                </span>
              )}
            </span>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-headline text-headline-lg text-foreground">{title}</h1>
          {description ? (
            <p className="max-w-3xl font-body text-body-sm text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
    </section>
  );
}
