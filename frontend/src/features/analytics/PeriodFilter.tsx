import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AnalyticsPeriod } from "@/lib/api/types";
import {
  PERIOD_PRESETS,
  detectPeriodPreset,
  formatAnalyticsPeriod,
  isValidIsoDate,
  periodRangeForPreset,
  type FixedPeriodPreset,
  type PeriodQueryParams,
} from "./helpers";

export function useAnalyticsPeriodParams(): PeriodQueryParams {
  const [searchParams] = useSearchParams();
  const query = searchParams.toString();
  return useMemo(() => {
    const current = new URLSearchParams(query);
    const from = current.get("from") ?? undefined;
    const to = current.get("to") ?? undefined;
    const params: PeriodQueryParams = {};
    if (from !== undefined) params.from = from;
    if (to !== undefined) params.to = to;
    return params;
  }, [query]);
}

const PRESET_LABELS: Record<FixedPeriodPreset, string> = {
  7: "7 days",
  30: "30 days",
  90: "90 days",
};

export function PeriodFilter({ period }: { period?: AnalyticsPeriod }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlFrom = searchParams.get("from") ?? "";
  const urlTo = searchParams.get("to") ?? "";
  const [fromInput, setFromInput] = useState(urlFrom);
  const [toInput, setToInput] = useState(urlTo);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (urlFrom && urlTo) {
      setFromInput(urlFrom);
      setToInput(urlTo);
    } else if (period) {
      setFromInput(period.from);
      setToInput(period.to);
    } else {
      setFromInput("");
      setToInput("");
    }
  }, [urlFrom, urlTo, period?.from, period?.to]);

  const detected = detectPeriodPreset(
    urlFrom || undefined,
    urlTo || undefined,
  );
  const activePreset: FixedPeriodPreset | null =
    detected === "default"
      ? 30
      : typeof detected === "number"
        ? detected
        : null;

  const applyPeriod = (from?: string, to?: string) => {
    setError(null);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (from && to) {
        next.set("from", from);
        next.set("to", to);
      } else {
        next.delete("from");
        next.delete("to");
      }
      next.delete("page");
      return next;
    });
  };

  const handlePreset = (preset: FixedPeriodPreset) => {
    if (preset === 30) {
      setFromInput("");
      setToInput("");
      applyPeriod();
      return;
    }
    const range = periodRangeForPreset(preset);
    setFromInput(range.from);
    setToInput(range.to);
    applyPeriod(range.from, range.to);
  };

  const handleCustomSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const from = fromInput.trim();
    const to = toInput.trim();

    if (!from && !to) {
      applyPeriod();
      return;
    }
    if (!from || !to) {
      setError(
        "Select both a start and end date, or clear both to use the default last 30 days.",
      );
      return;
    }
    if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
      setError("Enter valid calendar dates in YYYY-MM-DD format.");
      return;
    }
    if (from > to) {
      setError("The start date must be on or before the end date.");
      return;
    }
    applyPeriod(from, to);
  };

  return (
    <section
      aria-label="Analytics period filter"
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex flex-col gap-2">
          <span className="font-label text-label-sm uppercase tracking-wide text-muted-foreground">
            Reporting period
          </span>
          <div
            role="group"
            aria-label="Period presets"
            className="flex w-fit max-w-full flex-wrap items-center gap-1 rounded-sm bg-surface-secondary p-1"
          >
            {PERIOD_PRESETS.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant={activePreset === preset ? "primary" : "ghost"}
                aria-pressed={activePreset === preset}
                title={
                  preset === 30
                    ? "Default: last 30 calendar days ending today"
                    : `Last ${preset} calendar days ending today`
                }
                onClick={() => handlePreset(preset)}
              >
                {PRESET_LABELS[preset]}
              </Button>
            ))}
          </div>
          <p className="inline-flex items-center gap-2 font-body text-label-sm text-muted-foreground">
            <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {period
                ? `Resolved period: ${formatAnalyticsPeriod(period)}`
                : "Resolved period: last 30 calendar days by default"}
            </span>
          </p>
        </div>

        <form
          onSubmit={handleCustomSubmit}
          noValidate
          className="flex flex-col gap-2"
          aria-label="Custom period"
        >
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="analytics-from-date"
                className="font-label text-label-sm text-secondary-foreground"
              >
                From date
              </label>
              <Input
                id="analytics-from-date"
                type="date"
                value={fromInput}
                max={toInput || undefined}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setFromInput(event.target.value)}
                className="w-40"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="analytics-to-date"
                className="font-label text-label-sm text-secondary-foreground"
              >
                To date
              </label>
              <Input
                id="analytics-to-date"
                type="date"
                value={toInput}
                min={fromInput || undefined}
                aria-invalid={error ? true : undefined}
                onChange={(event) => setToInput(event.target.value)}
                className="w-40"
              />
            </div>
            <Button type="submit" variant="secondary">
              Apply
            </Button>
          </div>
          {error ? (
            <p role="alert" className="font-body text-body-sm text-danger">
              {error}
            </p>
          ) : null}
        </form>
      </div>
      <p className="font-body text-label-sm text-muted-foreground">
        Dates are inclusive calendar days interpreted in the server reporting
        timezone. Selecting 30 days uses the server default.
      </p>
    </section>
  );
}
