import type { TimeRange } from "../core/records.ts";
import type { TimeAdapter, TimeTick } from "../core/time-adapter.ts";
import { getDuration } from "./range.ts";
import { TICK_LIMIT } from "./ticks.ts";
import {
  assertTimecodeFormat,
  formatTimecode,
  getNextMultiple,
  getNominalRate,
  getNumberedFrame,
  type TimecodeFormat,
} from "./timecode.ts";

/** Shortest range shown, in frames. */
const MIN_FRAMES = 4;

/**
 * @param nominal - Numbers of a second.
 * @returns Distances between major ticks, in numbers of frames.
 */
const getSteps = (nominal: number): readonly number[] => {
  const inSecond = [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30].filter(
    (step) => step < nominal && nominal % step === 0,
  );
  const seconds = [1, 2, 5, 10, 15, 30];
  const hours = [1, 2, 3, 6, 12, 24];

  return [
    ...inSecond,
    ...seconds.map((count) => count * nominal),
    ...seconds.map((count) => count * 60 * nominal),
    ...hours.map((count) => count * 3_600 * nominal),
  ];
};

/**
 * @param step - Distance between major ticks.
 * @param nominal - Numbers of a second.
 * @returns Distance between minor ones, that are at whole frames.
 */
const getMinorStep = (step: number, nominal: number): number => {
  // Parts of minutes and seconds people count, then any that is whole.
  const unit = step > nominal && step % nominal === 0 ? nominal : 1;
  const parts = [5, 4, 3, 2].find((count) => step % (count * unit) === 0);

  return parts === undefined ? step : step / parts;
};

/**
 * @param minimum - Shortest distance between major ticks.
 * @param nominal - Numbers of a second.
 * @returns A whole number of days that is not shorter.
 */
const getLongStep = (minimum: number, nominal: number): number => {
  const day = nominal * 86_400;

  return Math.ceil(minimum / day) * day;
};

/**
 * Frames of a medium, from its first one, shown as timecodes.
 *
 * @param format - The frame rate, and how frames are numbered.
 * @returns The adapter: edits and the cursor are rounded to whole frames.
 * @throws TimelineUsageError when it is not a way frames are numbered.
 */
export const createFrameAdapter = (format: TimecodeFormat): TimeAdapter => {
  assertTimecodeFormat(format);

  const { numerator, denominator } = format.frameRate;
  const nominal = getNominalRate(format.frameRate);
  const steps = getSteps(nominal);
  const write = (frame: number): string => formatTimecode(frame, format);

  return {
    unit: "frame",
    defaultDuration: nominal * 60,
    minDuration: MIN_FRAMES,
    unitsPerSecond: numerator / denominator,
    quantize: (frame) => Math.round(frame) + 0,
    format: write,
    formatDuration: write,
    getTicks: (range: TimeRange, maxCount: number): readonly TimeTick[] => {
      const minimum = getDuration(range) / Math.max(1, maxCount);
      const step = steps.find((size) => size >= minimum) ?? getLongStep(minimum, nominal);
      const minor = getMinorStep(step, nominal);
      const ticks: TimeTick[] = [];

      for (
        let number = getNextMultiple(Math.ceil(range.start), minor, format);
        ticks.length < TICK_LIMIT;
        number += minor
      ) {
        const time = getNumberedFrame(number, format) + 0;
        if (time > range.end) break;
        // A number that is skipped resolves to the frame after it, which another tick may be at.
        if (time < range.start || time === ticks.at(-1)?.time) continue;

        ticks.push({ time, label: write(time), level: number % step === 0 ? "major" : "minor" });
      }

      return ticks;
    },
  };
};
