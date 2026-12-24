import { format, isValid, parseISO, subDays } from "date-fns";
import type { AnalyticsPeriod, AnalyticsScope } from "@/lib/api/types";
import { formatDuration } from "@/lib/utils";

export const PERIOD_PRESETS = [7, 30, 90] as const;
export type FixedPeriodPreset = (typeof PERIOD_PRESETS)[number];
export type DetectedPeriodPreset = FixedPeriodPreset | "custom" | "default";

export interface DateRange {
  from: string;
  to: string;
}

export interface PeriodQueryParams {
  from?: string;
  to?: string;
}

export function toIsoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  if (!isValid(parsed)) return false;
  return toIsoDate(parsed) === value;
}

/** Inclusive local calendar range ending today (days - 1 days back). */
export function periodRangeForPreset(days: number, now: Date = new Date()): DateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from = subDays(today, Math.max(0, days - 1));
  return { from: toIsoDate(from), to: toIsoDate(today) };
}

export function detectPeriodPreset(
  from: string | undefined,
  to: string | undefined,
  now: Date = new Date(),
): DetectedPeriodPreset {
  if (!from && !to) return "default";
  if (!from || !to) return "custom";
  for (const preset of PERIOD_PRESETS) {
    const range = periodRangeForPreset(preset, now);
    if (range.from === from && range.to === to) return preset;
  }
  return "custom";
}

function trimDecimal(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

/** Formats a 0–1 ratio as a percentage. Null/undefined render as an em dash. */
export function formatPercent(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio)) return "—";
  const percent = Math.round(ratio * 10000) / 100;
  return `${trimDecimal(percent, 2)}%`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-US");
}

export function formatMetricDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "—";
  return formatDuration(seconds, "—");
}

export function formatPeriodRange(from: string, to: string): string {
  const start = parseISO(from);
  const end = parseISO(to);
  if (!isValid(start) || !isValid(end)) return `${from} – ${to}`;
  if (from === to) return format(start, "MMM d, yyyy");

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (sameMonth) {
    return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
  }
  if (sameYear) {
    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  }
  return `${format(start, "MMM d, yyyy")} – ${format(end, "MMM d, yyyy")}`;
}

export function formatAnalyticsPeriod(period: AnalyticsPeriod): string {
  return `${formatPeriodRange(period.from, period.to)} · ${period.timezone}`;
}

export function scopeTitle(scope: AnalyticsScope): string {
  switch (scope.type) {
    case "company":
      return "Company-wide analytics";
    case "department":
      return "Department analytics";
    default:
      return "Your performance";
  }
}

export function scopeDescription(scope: AnalyticsScope): string {
  switch (scope.type) {
    case "company":
      return "Live operational metrics across every department for the selected period.";
    case "department":
      return scope.departmentId
        ? "Live operational metrics for employees currently assigned to your department."
        : "Your account is not assigned to a department, so no department data is included.";
    default:
      return "Live operational metrics for your own assignments, reports and tracked time.";
  }
}

export const RATING_OPTIONS = [
  { value: 1, label: "Needs improvement" },
  { value: 2, label: "Developing" },
  { value: 3, label: "Meets expectations" },
  { value: 4, label: "Exceeds expectations" },
  { value: 5, label: "Outstanding" },
] as const;

export function ratingLabel(value: number): string {
  return RATING_OPTIONS.find((option) => option.value === value)?.label ?? "—";
}

export const EVALUATION_RATING_FIELDS = [
  { name: "workQuality", label: "Work quality" },
  { name: "reliability", label: "Reliability" },
  { name: "communication", label: "Communication" },
  { name: "initiative", label: "Initiative" },
] as const;

/** Builds an analytics path preserving the selected period query params. */
export function analyticsLink(
  path: string,
  params: PeriodQueryParams = {},
): string {
  const search = new URLSearchParams();
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
