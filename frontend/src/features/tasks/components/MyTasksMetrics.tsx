import { cn } from "@/lib/utils";

export type MyTasksKpi = {
  label: string;
  value: number;
  helper: string;
  tone: "default" | "primary" | "success" | "danger";
};

const KPI_TONE_CLASSES: Record<MyTasksKpi["tone"], string> = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  danger: "text-danger",
};

export function MyTasksMetrics({
  kpis,
  loading,
  error,
}: {
  kpis: MyTasksKpi[];
  loading: boolean;
  error: boolean;
}) {
  return (
    <section
      aria-label="My task metrics"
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
          {loading ? (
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
              {error ? "—" : kpi.value}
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
