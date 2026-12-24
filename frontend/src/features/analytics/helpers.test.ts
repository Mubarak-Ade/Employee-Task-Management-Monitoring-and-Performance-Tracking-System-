import { describe, expect, it } from "vitest";
import {
  analyticsLink,
  detectPeriodPreset,
  formatAnalyticsPeriod,
  formatCount,
  formatMetricDuration,
  formatPercent,
  formatPeriodRange,
  isValidIsoDate,
  periodRangeForPreset,
  RATING_OPTIONS,
  ratingLabel,
  scopeDescription,
  scopeTitle,
  toIsoDate,
} from "./helpers";

describe("analytics date helpers", () => {
  const now = new Date(2026, 0, 15, 14, 30);

  it("formats local calendar dates as YYYY-MM-DD", () => {
    expect(toIsoDate(now)).toBe("2026-01-15");
  });

  it("builds inclusive 7, 30 and 90 day presets ending today", () => {
    expect(periodRangeForPreset(7, now)).toEqual({
      from: "2026-01-09",
      to: "2026-01-15",
    });
    expect(periodRangeForPreset(30, now)).toEqual({
      from: "2025-12-17",
      to: "2026-01-15",
    });
    expect(periodRangeForPreset(90, now)).toEqual({
      from: "2025-10-18",
      to: "2026-01-15",
    });
  });

  it("detects default, preset and custom URL periods", () => {
    expect(detectPeriodPreset(undefined, undefined, now)).toBe("default");
    expect(detectPeriodPreset("2026-01-09", undefined, now)).toBe("custom");
    expect(detectPeriodPreset("2026-01-09", "2026-01-15", now)).toBe(7);
    expect(detectPeriodPreset("2025-12-17", "2026-01-15", now)).toBe(30);
    expect(detectPeriodPreset("2025-10-18", "2026-01-15", now)).toBe(90);
    expect(detectPeriodPreset("2025-12-01", "2025-12-31", now)).toBe("custom");
  });

  it("validates calendar dates including leap years", () => {
    expect(isValidIsoDate("2026-01-15")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-2-5")).toBe(false);
    expect(isValidIsoDate("not-a-date")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });

  it("formats period ranges compactly and includes the timezone", () => {
    expect(formatPeriodRange("2026-01-01", "2026-01-31")).toBe(
      "Jan 1 – 31, 2026",
    );
    expect(formatPeriodRange("2026-01-15", "2026-01-15")).toBe("Jan 15, 2026");
    expect(formatPeriodRange("2025-12-17", "2026-01-15")).toBe(
      "Dec 17, 2025 – Jan 15, 2026",
    );
    expect(
      formatAnalyticsPeriod({
        from: "2026-01-01",
        to: "2026-01-31",
        timezone: "Africa/Nairobi",
      }),
    ).toBe("Jan 1 – 31, 2026 · Africa/Nairobi");
  });
});

describe("analytics metric formatting", () => {
  it("formats ratios as percentages and renders null as an em dash", () => {
    expect(formatPercent(0.5)).toBe("50%");
    expect(formatPercent(0.3333)).toBe("33.33%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");
  });

  it("formats counts and durations with null fallbacks", () => {
    expect(formatCount(1200)).toBe("1,200");
    expect(formatCount(0)).toBe("0");
    expect(formatCount(null)).toBe("—");
    expect(formatMetricDuration(3600)).toBe("1h 00m");
    expect(formatMetricDuration(90)).toBe("1m 30s");
    expect(formatMetricDuration(0)).toBe("0s");
    expect(formatMetricDuration(null)).toBe("—");
  });

  it("describes scopes for overview pages", () => {
    expect(
      scopeTitle({ type: "company", departmentId: null, employeeId: null }),
    ).toBe("Company-wide analytics");
    expect(
      scopeDescription({ type: "department", departmentId: "dept-1", employeeId: null }),
    ).toContain("your department");
    expect(
      scopeDescription({ type: "department", departmentId: null, employeeId: null }),
    ).toContain("not assigned to a department");
    expect(
      scopeDescription({ type: "self", departmentId: null, employeeId: "staff-1" }),
    ).toContain("your own assignments");
  });

  it("labels the five evaluation ratings", () => {
    expect(RATING_OPTIONS).toHaveLength(5);
    expect(ratingLabel(1)).toBe("Needs improvement");
    expect(ratingLabel(5)).toBe("Outstanding");
    expect(ratingLabel(9)).toBe("—");
  });

  it("builds analytics links preserving only period params", () => {
    expect(analyticsLink("/analytics/tasks")).toBe("/analytics/tasks");
    expect(
      analyticsLink("/analytics/employees/staff-1", {
        from: "2026-12-01",
        to: "2026-12-15",
      }),
    ).toBe(
      "/analytics/employees/staff-1?from=2026-12-01&to=2026-12-15",
    );
  });
});
