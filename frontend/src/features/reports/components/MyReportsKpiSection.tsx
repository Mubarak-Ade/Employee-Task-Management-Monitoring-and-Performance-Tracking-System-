import { cn } from "@/lib/utils";

export interface MyReportKpi {
  label: string;
  value: number | null;
  helper: string;
  tone: "default" | "primary" | "warning" | "danger";
}

const KPI_TONE_CLASSES: Record<MyReportKpi["tone"], string> = {
  default: "text-foreground",
  primary: "text-primary",
  warning: "text-warning",
  danger: "text-danger",
};

interface MyReportsKpiSectionProps {
  kpis: MyReportKpi[];
  countsLoading: boolean;
  countsError: boolean;
}

export function MyReportsKpiSection({
  kpis,
  countsLoading,
  countsError,
}: MyReportsKpiSectionProps) {
  return (
    <section
      aria-label="Personal report metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {kpis.map((kpi) => (
        <article
          key={kpi.label}
          className="flex flex-col gap-1 rounded-md border border-border bg-card p-5 shadow-sm"
        >
          <span className="font-label text-label-md text-secondary-foreground">
            {kpi.label}
          </span>
          {countsLoading ? (
            <span
              className="my-0.5 block h-8 w-16 animate-pulse rounded-sm bg-surface-secondary"
              aria-hidden="true"
            />
          ) : (
            <span
              className={cn(
                "font-headline text-headline-lg tabular-nums",
                KPI_TONE_CLASSES[kpi.tone],
              )}
            >
              {countsError || kpi.value === null ? "—" : kpi.value}
            </span>
          )}
          <span className="font-label text-label-sm text-muted-foreground">
            {kpi.helper}
          </span>
        </article>
      ))}
    </section>
  );
}
