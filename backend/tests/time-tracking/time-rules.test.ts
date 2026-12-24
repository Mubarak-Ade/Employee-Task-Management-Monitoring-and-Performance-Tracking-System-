import { describe, expect, it } from "vitest";
import {
  durationSeconds,
  intervalsOverlap,
  isValidClosedInterval,
} from "../../src/modules/time-tracking/time-rules.js";

const at = (value: string) => new Date(value);

describe("time-tracking interval rules", () => {
  it("validates closed intervals", () => {
    expect(
      isValidClosedInterval(
        at("2026-12-18T09:00:00.000Z"),
        at("2026-12-18T10:00:00.000Z"),
      ),
    ).toBe(true);
    expect(
      isValidClosedInterval(
        at("2026-12-18T10:00:00.000Z"),
        at("2026-12-18T10:00:00.000Z"),
      ),
    ).toBe(false);
    expect(
      isValidClosedInterval(
        at("2026-12-18T10:00:00.000Z"),
        at("2026-12-18T09:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("computes closed and open durations in whole seconds", () => {
    expect(
      durationSeconds({
        startedAt: at("2026-12-18T09:00:00.000Z"),
        endedAt: at("2026-12-18T10:30:15.900Z"),
      }),
    ).toBe(5415);

    expect(
      durationSeconds(
        {
          startedAt: at("2026-12-18T09:00:00.000Z"),
          endedAt: null,
        },
        at("2026-12-18T09:20:05.000Z"),
      ),
    ).toBe(1205);

    expect(
      durationSeconds({
        startedAt: at("2026-12-18T10:00:00.000Z"),
        endedAt: at("2026-12-18T09:00:00.000Z"),
      }),
    ).toBe(0);
  });

  it("detects overlapping intervals while allowing adjacent intervals", () => {
    const morning = {
      startedAt: at("2026-12-18T09:00:00.000Z"),
      endedAt: at("2026-12-18T10:00:00.000Z"),
    };
    const adjacent = {
      startedAt: at("2026-12-18T10:00:00.000Z"),
      endedAt: at("2026-12-18T11:00:00.000Z"),
    };
    const overlapping = {
      startedAt: at("2026-12-18T09:30:00.000Z"),
      endedAt: at("2026-12-18T10:30:00.000Z"),
    };
    const open = {
      startedAt: at("2026-12-18T09:30:00.000Z"),
      endedAt: null,
    };
    const earlier = {
      startedAt: at("2026-12-18T08:00:00.000Z"),
      endedAt: at("2026-12-18T09:00:00.000Z"),
    };

    expect(intervalsOverlap(morning, adjacent)).toBe(false);
    expect(intervalsOverlap(morning, overlapping)).toBe(true);
    expect(intervalsOverlap(morning, open)).toBe(true);
    expect(intervalsOverlap(open, earlier)).toBe(false);
    expect(intervalsOverlap(open, open)).toBe(true);
  });
});
