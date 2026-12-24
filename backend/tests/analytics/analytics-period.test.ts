import { describe, expect, it } from "vitest";
import { AppError } from "../../src/shared/errors/app-error.js";
import {
  addCalendarDays,
  resolveAnalyticsPeriod,
  startOfDayInTimeZone,
} from "../../src/modules/analytics/analytics-period.js";

function expectValidationError(fn: () => unknown, message: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    const appError = error as AppError;
    expect(appError.statusCode).toBe(400);
    expect(appError.code).toBe("VALIDATION_ERROR");
    expect(appError.message).toBe(message);
    return;
  }
  throw new Error("Expected a validation error");
}

describe("analytics period helpers", () => {
  it("adds calendar days across month and year boundaries", () => {
    expect(addCalendarDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addCalendarDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addCalendarDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addCalendarDays("2024-02-28", 1)).toBe("2024-02-29");
  });

  it("defaults to the last 30 calendar days in the app timezone", () => {
    const utc = resolveAnalyticsPeriod({
      timeZone: "UTC",
      now: new Date("2026-01-15T10:00:00.000Z"),
    });
    expect(utc).toMatchObject({
      from: "2025-12-17",
      to: "2026-01-15",
      timezone: "UTC",
    });
    expect(utc.start.toISOString()).toBe("2025-12-17T00:00:00.000Z");
    expect(utc.endExclusive.toISOString()).toBe("2026-01-16T00:00:00.000Z");

    const newYork = resolveAnalyticsPeriod({
      timeZone: "America/New_York",
      now: new Date("2026-01-01T02:00:00.000Z"),
    });
    expect(newYork).toMatchObject({
      from: "2025-12-02",
      to: "2025-12-31",
      timezone: "America/New_York",
    });
  });

  it("resolves inclusive from/to dates to UTC boundaries", () => {
    const period = resolveAnalyticsPeriod({
      from: "2026-01-01",
      to: "2026-01-31",
      timeZone: "UTC",
      now: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(period.start.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(period.endExclusive.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("converts local midnight across DST and non-whole-hour offsets", () => {
    expect(
      startOfDayInTimeZone("2026-01-01", "America/New_York").toISOString(),
    ).toBe("2026-01-01T05:00:00.000Z");
    expect(
      startOfDayInTimeZone("2026-03-09", "America/New_York").toISOString(),
    ).toBe("2026-03-09T04:00:00.000Z");
    expect(
      startOfDayInTimeZone("2026-01-01", "Asia/Kolkata").toISOString(),
    ).toBe("2025-12-31T18:30:00.000Z");
  });

  it("rejects partial pairs, invalid dates and reversed ranges", () => {
    expectValidationError(
      () =>
        resolveAnalyticsPeriod({
          from: "2026-01-01",
          timeZone: "UTC",
        }),
      "from and to must be provided together",
    );
    expectValidationError(
      () =>
        resolveAnalyticsPeriod({
          to: "2026-01-01",
          timeZone: "UTC",
        }),
      "from and to must be provided together",
    );
    expectValidationError(
      () =>
        resolveAnalyticsPeriod({
          from: "2026-02-30",
          to: "2026-03-01",
          timeZone: "UTC",
        }),
      "from and to must be valid YYYY-MM-DD dates",
    );
    expectValidationError(
      () =>
        resolveAnalyticsPeriod({
          from: "2026-02-01",
          to: "2026-01-01",
          timeZone: "UTC",
        }),
      "from must be on or before to",
    );
  });
});
