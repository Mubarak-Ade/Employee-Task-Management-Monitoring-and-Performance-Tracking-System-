export interface TimeInterval {
  startedAt: Date;
  endedAt: Date | null;
}

const MILLISECONDS_PER_SECOND = 1000;

export function isValidClosedInterval(startedAt: Date, endedAt: Date): boolean {
  const startedAtMs = startedAt.getTime();
  const endedAtMs = endedAt.getTime();

  return (
    Number.isFinite(startedAtMs) &&
    Number.isFinite(endedAtMs) &&
    endedAtMs > startedAtMs
  );
}

export function durationSeconds(
  interval: TimeInterval,
  now: Date = new Date(),
): number {
  const endedAt = interval.endedAt ?? now;
  const differenceMs = endedAt.getTime() - interval.startedAt.getTime();

  if (!Number.isFinite(differenceMs) || differenceMs <= 0) {
    return 0;
  }

  return Math.floor(differenceMs / MILLISECONDS_PER_SECOND);
}

export function intervalsOverlap(
  first: TimeInterval,
  second: TimeInterval,
): boolean {
  const firstStart = first.startedAt.getTime();
  const secondStart = second.startedAt.getTime();
  const firstEnd =
    first.endedAt === null
      ? Number.POSITIVE_INFINITY
      : first.endedAt.getTime();
  const secondEnd =
    second.endedAt === null
      ? Number.POSITIVE_INFINITY
      : second.endedAt.getTime();

  return firstStart < secondEnd && secondStart < firstEnd;
}
