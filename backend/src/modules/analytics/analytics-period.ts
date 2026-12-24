import { AppError } from "../../shared/errors/app-error.js";
import {
  isValidCalendarDate,
  todayInTimeZone,
} from "../daily-reports/daily-report-dates.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PERIOD_DAYS = 30;

export interface ResolvedAnalyticsPeriod {
  from: string;
  to: string;
  timezone: string;
  start: Date;
  endExclusive: Date;
}

export interface ResolveAnalyticsPeriodInput {
  from?: string;
  to?: string;
  timeZone: string;
  now?: Date;
}

function invalidPeriod(message: string): AppError {
  return new AppError(400, "VALIDATION_ERROR", message);
}

export function addCalendarDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw invalidPeriod("Invalid calendar date");
  }

  const value = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS);
  const nextYear = value.getUTCFullYear();
  const nextMonth = String(value.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(value.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getZonedParts(instant: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const values = new Map<string, number>();
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== "literal") {
      values.set(part.type, Number(part.value));
    }
  }

  return {
    year: values.get("year") ?? 0,
    month: values.get("month") ?? 0,
    day: values.get("day") ?? 0,
    hour: values.get("hour") ?? 0,
    minute: values.get("minute") ?? 0,
    second: values.get("second") ?? 0,
  };
}

function getTimeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = getZonedParts(instant, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Converts a calendar date's local midnight in the given IANA timezone to the
 * corresponding UTC instant.
 */
export function startOfDayInTimeZone(date: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw invalidPeriod("Invalid calendar date");
  }

  const localMidnightAsUtc = Date.UTC(year, month - 1, day);
  const firstOffset = getTimeZoneOffsetMs(new Date(localMidnightAsUtc), timeZone);
  let instant = localMidnightAsUtc - firstOffset;
  const correctedOffset = getTimeZoneOffsetMs(new Date(instant), timeZone);
  if (correctedOffset !== firstOffset) {
    instant = localMidnightAsUtc - correctedOffset;
  }

  return new Date(instant);
}

export function resolveAnalyticsPeriod(
  input: ResolveAnalyticsPeriodInput,
): ResolvedAnalyticsPeriod {
  const { from, to, timeZone } = input;
  const now = input.now ?? new Date();

  if ((from === undefined) !== (to === undefined)) {
    throw invalidPeriod("from and to must be provided together");
  }

  let resolvedFrom: string;
  let resolvedTo: string;

  if (from === undefined || to === undefined) {
    resolvedTo = todayInTimeZone(timeZone, now);
    resolvedFrom = addCalendarDays(resolvedTo, -(DEFAULT_PERIOD_DAYS - 1));
  } else {
    if (!isValidCalendarDate(from) || !isValidCalendarDate(to)) {
      throw invalidPeriod("from and to must be valid YYYY-MM-DD dates");
    }
    if (from > to) {
      throw invalidPeriod("from must be on or before to");
    }
    resolvedFrom = from;
    resolvedTo = to;
  }

  return {
    from: resolvedFrom,
    to: resolvedTo,
    timezone: timeZone,
    start: startOfDayInTimeZone(resolvedFrom, timeZone),
    endExclusive: startOfDayInTimeZone(
      addCalendarDays(resolvedTo, 1),
      timeZone,
    ),
  };
}
