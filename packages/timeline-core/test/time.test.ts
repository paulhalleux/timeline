import { describe, expect, it } from "vitest";

import {
  addWallTime,
  clampRange,
  createTimeScale,
  elapsedMilliseconds,
  epochMilliseconds,
  fitRange,
  formatElapsed,
  formatMilliseconds,
  getCalendarDays,
  intersectRanges,
  numericTime,
  TimelineUsageError,
  zoomRange,
} from "../src/index.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("createTimeScale", () => {
  it.each([
    [{ start: 0, end: 100 }, 800],
    [{ start: -5_000, end: -10 }, 333],
    [{ start: 1_700_000_000_000, end: 1_700_000_100_000 }, 1_200],
  ])("converts times of %o to positions and back", (range, width) => {
    const scale = createTimeScale(range, width);

    expect(scale.toX(range.start)).toBe(0);
    expect(scale.toX(range.end)).toBe(width);
    for (const share of [-0.5, 0, 0.25, 1, 1.5]) {
      const time = range.start + share * (range.end - range.start);
      expect(scale.toTime(scale.toX(time))).toBeCloseTo(time, 3);
    }
  });

  it.each([
    [{ start: 1, end: 1 }, 100],
    [{ start: 1, end: 0 }, 100],
    [{ start: NaN, end: 1 }, 100],
    [{ start: 0, end: Infinity }, 100],
    [{ start: 0, end: 1 }, 0],
  ])("refuses %o in %d pixels", (range, width) => {
    expect(() => createTimeScale(range, width)).toThrow(TimelineUsageError);
  });
});

describe("zoomRange", () => {
  it.each([0.5, 1, 3])("keeps the anchor in place by a factor of %d", (factor) => {
    const range = { start: -20, end: 80 };
    const anchor = 10;
    const zoomed = zoomRange(range, factor, anchor);

    expect(zoomed.end - zoomed.start).toBeCloseTo(100 * factor);
    expect(createTimeScale(zoomed, 500).toX(anchor)).toBeCloseTo(
      createTimeScale(range, 500).toX(anchor),
    );
  });

  it.each([0, -1, NaN, Infinity])("refuses a factor of %d", (factor) => {
    expect(() => zoomRange({ start: 0, end: 1 }, factor, 0)).toThrow(TimelineUsageError);
  });
});

describe("clampRange", () => {
  it.each([
    [{ start: -10, end: 10 }, { min: 0 }, { start: 0, end: 20 }],
    [{ start: 90, end: 110 }, { max: 100 }, { start: 80, end: 100 }],
    [{ start: 0, end: 10 }, { maxDuration: 4 }, { start: 3, end: 7 }],
    [{ start: 0, end: 2 }, { minDuration: 4 }, { start: -1, end: 3 }],
    [
      { start: -50, end: 150 },
      { min: 0, max: 100 },
      { start: 0, end: 100 },
    ],
  ])("brings %o within %o", (range, limits, expected) => {
    expect(clampRange(range, limits)).toEqual(expected);
  });

  it("gives the same range when it is within limits", () => {
    const range = { start: 1, end: 2 };

    expect(clampRange(range, { min: 0, max: 10, minDuration: 1 })).toBe(range);
  });

  it("keeps the anchor in place when the duration changes", () => {
    expect(clampRange({ start: 0, end: 10 }, { maxDuration: 5 }, 0)).toEqual({ start: 0, end: 5 });
  });
});

describe("fitRange", () => {
  it("leaves space around an extent, and gives one to a point", () => {
    expect(fitRange({ start: 0, end: 100 }, 0.1, 50)).toEqual({ start: -10, end: 110 });
    expect(fitRange({ start: 10, end: 10 }, 0.1, 50)).toEqual({ start: -15, end: 35 });
  });
});

describe("intersectRanges", () => {
  it("gives what ranges share, which those that touch do not", () => {
    expect(intersectRanges({ start: 0, end: 10 }, { start: 5, end: 20 })).toEqual({
      start: 5,
      end: 10,
    });
    expect(intersectRanges({ start: 0, end: 10 }, { start: 10, end: 20 })).toBeUndefined();
  });
});

describe("numericTime", () => {
  it("places major ticks at round numbers", () => {
    const ticks = numericTime().getTicks({ start: -10, end: 10 }, 5);

    expect(ticks.filter(({ level }) => level === "major").map(({ label }) => label)).toEqual([
      "-10",
      "-5",
      "0",
      "5",
      "10",
    ]);
  });

  it("labels fractions without errors of computation", () => {
    const ticks = numericTime().getTicks({ start: 0, end: 0.6 }, 6);

    expect(ticks.filter(({ level }) => level === "major").map(({ label }) => label)).toEqual([
      "0",
      "0.1",
      "0.2",
      "0.3",
      "0.4",
      "0.5",
      "0.6",
    ]);
  });
});

describe("elapsedMilliseconds", () => {
  it.each([
    [10 * MINUTE, 5, ["0:00", "2:00", "4:00", "6:00", "8:00", "10:00"]],
    [2_000, 4, ["0:00", "0:00.500", "0:01", "0:01.500", "0:02"]],
    [100 * HOUR, 5, ["0:00", "20:00:00", "40:00:00", "60:00:00", "80:00:00", "100:00:00"]],
  ])("labels %d ms with at most %d steps", (end, maxCount, labels) => {
    const ticks = elapsedMilliseconds().getTicks({ start: 0, end }, maxCount);

    expect(ticks.filter(({ level }) => level === "major").map(({ label }) => label)).toEqual(
      labels,
    );
  });
});

describe("epochMilliseconds", () => {
  const adapter = epochMilliseconds({ timeZone: "Europe/Brussels", locale: "en-GB" });
  const getMajor = (start: string, end: string, maxCount: number) =>
    adapter
      .getTicks({ start: Date.parse(start), end: Date.parse(end) }, maxCount)
      .filter(({ level }) => level === "major");

  it("places days at midnights of the time zone, as long as they are", () => {
    // Clocks go back on 25 October 2026: that day has 25 hours.
    const days = getMajor("2026-10-23T22:00:00Z", "2026-10-26T23:00:00Z", 4);

    expect(days.map(({ time }) => new Date(time).toISOString())).toEqual([
      "2026-10-23T22:00:00.000Z",
      "2026-10-24T22:00:00.000Z",
      "2026-10-25T23:00:00.000Z",
      "2026-10-26T23:00:00.000Z",
    ]);
    expect(days.map(({ label }) => label)).toEqual(["24 Oct", "25 Oct", "26 Oct", "27 Oct"]);
  });

  it("leaves out hours that clocks skip", () => {
    // Clocks go from 2:00 to 3:00 on 29 March 2026.
    const hours = getMajor("2026-03-29T00:00:00Z", "2026-03-29T03:00:00Z", 4);

    expect(hours.map(({ label }) => label)).toEqual(["01:00", "03:00", "04:00", "05:00"]);
  });

  it("starts weeks on Mondays, months on firsts, and years in January", () => {
    expect(
      getMajor("2026-06-01T00:00:00Z", "2026-07-01T00:00:00Z", 5).map(({ label }) => label),
    ).toEqual(["8 Jun", "15 Jun", "22 Jun", "29 Jun"]);
    expect(
      getMajor("2025-12-15T00:00:00Z", "2026-03-15T00:00:00Z", 3).map(({ label }) => label),
    ).toEqual(["Jan 2026", "Feb 2026", "Mar 2026"]);
    expect(
      getMajor("2020-06-01T00:00:00Z", "2041-06-01T00:00:00Z", 5).map(({ label }) => label),
    ).toEqual(["2025", "2030", "2035", "2040"]);
  });

  it("labels the first time of a day with the day", () => {
    const labels = getMajor("2026-06-01T20:00:00Z", "2026-06-02T02:00:00Z", 6).map(
      ({ label }) => label,
    );

    expect(labels).toEqual(["22:00", "23:00", "2 Jun", "01:00", "02:00", "03:00", "04:00"]);
  });

  it.each([MINUTE, HOUR, DAY, 30 * DAY, 365 * DAY, 50 * 365 * DAY])(
    "gives ticks in order, within a range of %d ms, as few as asked",
    (duration) => {
      const start = Date.parse("2026-03-28T10:17:00Z");
      const ticks = adapter.getTicks({ start, end: start + duration }, 8);
      const times = ticks.map(({ time }) => time);

      expect(times).toEqual([...new Set(times)].toSorted((left, right) => left - right));
      expect(times.every((time) => time >= start && time <= start + duration)).toBe(true);
      expect(ticks.filter(({ level }) => level === "major").length).toBeLessThanOrEqual(9);
      expect(ticks.length).toBeGreaterThan(0);
    },
  );
});

describe("formatElapsed", () => {
  it.each([
    [0, "0:00"],
    [65_000, "1:05"],
    [3_605_250, "1:00:05.250"],
    [-1_500, "-0:01.500"],
    [-0.2, "0:00"],
  ])("writes %d as %s", (time, text) => {
    expect(formatElapsed(time)).toBe(text);
  });
});

describe("formatMilliseconds", () => {
  it.each([
    [250, "250 ms"],
    [1_500, "1.5 s"],
    [150 * MINUTE, "2 h 30 min"],
    [DAY + HOUR, "1 d 1 h"],
    [-MINUTE, "-1 min"],
  ])("writes %d as %s", (duration, text) => {
    expect(formatMilliseconds(duration)).toBe(text);
  });
});

describe("calendar days", () => {
  const timeZone = "Europe/Paris";
  const at = (text: string) => Date.parse(text);

  it("are as long as clocks make them", () => {
    // Clocks go forward on 2026-03-29, and back on 2026-10-25.
    const days = (from: string, to: string) =>
      getCalendarDays({ start: at(from), end: at(to) }, timeZone).map(
        ({ start, end, weekday }) => [(end - start) / HOUR, weekday] as const,
      );

    expect(days("2026-03-28T12:00:00Z", "2026-03-30T12:00:00Z")).toEqual([
      [24, 6],
      [23, 7],
      [24, 1],
    ]);
    expect(days("2026-10-24T22:00:00Z", "2026-10-25T23:00:00Z")).toEqual([[25, 7]]);
    expect(days("1969-12-31T10:00:00Z", "1969-12-31T11:00:00Z")).toEqual([[24, 3]]);
  });

  it("are the same time of the day apart", () => {
    const start = at("2026-03-28T08:00:00Z");

    expect(addWallTime(start, DAY, timeZone)).toBe(at("2026-03-29T07:00:00Z"));
    expect(addWallTime(start, -DAY, timeZone)).toBe(start - DAY);
  });

  it("are what a quantum rounds in", () => {
    const days = epochMilliseconds({ timeZone, quantum: DAY });
    expect(days.quantize?.(at("2026-03-29T15:00:00Z"))).toBe(at("2026-03-29T22:00:00Z"));

    const quarters = epochMilliseconds({ timeZone, quantum: 15 * MINUTE });
    expect(quarters.quantize?.(at("2026-06-01T10:08:00Z"))).toBe(at("2026-06-01T10:15:00Z"));
    // Clocks show 02:30 twice: each stays where it is.
    expect(quarters.quantize?.(at("2026-10-25T00:31:00Z"))).toBe(at("2026-10-25T00:30:00Z"));
    expect(quarters.quantize?.(at("2026-10-25T01:31:00Z"))).toBe(at("2026-10-25T01:30:00Z"));
    expect(epochMilliseconds().quantize?.(1)).toBeUndefined();
  });
});
