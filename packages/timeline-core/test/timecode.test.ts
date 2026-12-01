import { describe, expect, it } from "vitest";

import {
  createFrameAdapter,
  formatTimecode,
  type FrameRate,
  framesToSeconds,
  parseTimecode,
  secondsToFrame,
  TimelineUsageError,
} from "../src/index.ts";

const FPS_25 = { numerator: 25, denominator: 1 };
const FPS_23_976 = { numerator: 24_000, denominator: 1_001 };
const FPS_29_97 = { numerator: 30_000, denominator: 1_001 };
const FPS_59_94 = { numerator: 60_000, denominator: 1_001 };
const DROP = { frameRate: FPS_29_97, dropFrame: true };
const DROP_60 = { frameRate: FPS_59_94, dropFrame: true };

describe("formatTimecode", () => {
  it.each([
    [0, { frameRate: FPS_25 }, "00:00:00:00"],
    [90_061 * 25 + 24, { frameRate: FPS_25 }, "25:01:01:24"],
    [-26, { frameRate: FPS_25 }, "-00:00:01:01"],
    [24, { frameRate: FPS_23_976 }, "00:00:01:00"],
    [1_799, DROP, "00:00:59;29"],
    [1_800, DROP, "00:01:00;02"],
    [17_981, DROP, "00:09:59;29"],
    [17_982, DROP, "00:10:00;00"],
    [107_892, DROP, "01:00:00;00"],
    [2_589_408, DROP, "24:00:00;00"],
    [3_599, DROP_60, "00:00:59;59"],
    [3_600, DROP_60, "00:01:00;04"],
  ])("numbers frame %d of %o", (frame, format, timecode) => {
    expect(formatTimecode(frame, format)).toBe(timecode);
  });

  it("skips numbers so that timecodes keep up with clocks, to a frame in an hour", () => {
    const frame = secondsToFrame(3_600, FPS_29_97);

    expect(formatTimecode(frame, DROP)).toBe("01:00:00;00");
    expect(formatTimecode(frame, { frameRate: FPS_29_97 })).toBe("00:59:56:12");
  });
});

describe("parseTimecode", () => {
  it.each([DROP, DROP_60, { frameRate: FPS_25 }, { frameRate: FPS_23_976 }])(
    "finds the frame of every timecode, over a day of %o",
    (format) => {
      // Every frame of the first 20 minutes, then some of the day.
      for (let frame = 0; frame < 6_000_000; frame += frame < 72_000 ? 1 : 997) {
        const found = parseTimecode(formatTimecode(frame, format), format);
        if (found !== frame) throw new Error(`Frame ${frame} was found as ${found}.`);
      }

      expect(parseTimecode("-00:00:01:01", format)).toBeLessThan(0);
    },
  );

  it.each(["00:01:00;00", "00:01:00;01", "00:00:00;30", "00:60:00;00", "1:2", "now"])(
    "finds no frame for %s",
    (timecode) => {
      expect(parseTimecode(timecode, DROP)).toBeUndefined();
    },
  );
});

describe("secondsToFrame", () => {
  it.each([FPS_25, FPS_23_976, FPS_29_97, FPS_59_94])(
    "inverts framesToSeconds at %o, for every frame of a day sampled",
    (rate: FrameRate) => {
      for (let frame = 0; frame < 6_000_000; frame += 1_009) {
        const start = framesToSeconds(frame, rate);
        const middle = framesToSeconds(frame + 0.5, rate);
        if (secondsToFrame(start, rate) !== frame || secondsToFrame(middle, rate) !== frame) {
          throw new Error(`Frame ${frame} was not found.`);
        }
      }

      expect(secondsToFrame(0, rate)).toBe(0);
    },
  );
});

describe("createFrameAdapter", () => {
  const getMajor = (
    adapter: ReturnType<typeof createFrameAdapter>,
    start: number,
    end: number,
    count: number,
  ) => adapter.getTicks({ start, end }, count).filter(({ level }) => level === "major");

  it("rounds to whole frames, and tells how many a second has", () => {
    const adapter = createFrameAdapter({ frameRate: FPS_29_97, dropFrame: true });

    expect(adapter.quantize?.(12.4)).toBe(12);
    expect(adapter.quantize?.(-0.2)).toBe(0);
    expect(adapter.unitsPerSecond).toBeCloseTo(29.97, 2);
    expect(adapter.format(1_800)).toBe("00:01:00;02");
  });

  it("places ticks at round timecodes, frame by frame when there is room", () => {
    const adapter = createFrameAdapter({ frameRate: FPS_25 });

    expect(getMajor(adapter, 0, 50, 2).map(({ label }) => label)).toEqual([
      "00:00:00:00",
      "00:00:01:00",
      "00:00:02:00",
    ]);
    expect(getMajor(adapter, 10, 14, 4).map(({ time }) => time)).toEqual([10, 11, 12, 13, 14]);
  });

  it("places them at the first frame of minutes that skip numbers", () => {
    const adapter = createFrameAdapter(DROP);

    expect(getMajor(adapter, 0, 19_000, 11).map(({ label }) => label)).toEqual([
      "00:00:00;00",
      ...Array.from({ length: 9 }, (_, minute) => `00:0${minute + 1}:00;02`),
      "00:10:00;00",
    ]);
  });

  it.each([4, 60, 1_500, 45_000, 2_000_000, 90_000_000])(
    "gives whole frames, in order, as few as asked, over %d frames",
    (duration) => {
      for (const format of [DROP, DROP_60, { frameRate: FPS_25 }, { frameRate: FPS_23_976 }]) {
        for (const start of [-777, 0, 1_733]) {
          const range = { start, end: start + duration };
          const ticks = createFrameAdapter(format).getTicks(range, 8);
          const times = ticks.map(({ time }) => time);

          expect(times).toEqual([...new Set(times)].toSorted((left, right) => left - right));
          expect(times.every(Number.isInteger)).toBe(true);
          expect(times.every((time) => time >= start && time <= range.end)).toBe(true);
          expect(ticks.filter(({ level }) => level === "major").length).toBeLessThanOrEqual(9);
        }
      }
    },
  );

  it.each([
    { frameRate: FPS_25, dropFrame: true },
    { frameRate: { numerator: 29.97, denominator: 1 } },
    { frameRate: { numerator: 0, denominator: 1 } },
  ])("refuses %o", (format) => {
    expect(() => createFrameAdapter(format)).toThrow(TimelineUsageError);
  });
});
