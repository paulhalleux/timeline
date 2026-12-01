import { TimelineUsageError } from "../core/errors.ts";
import type { TimeRange } from "../core/records.ts";
import { assertRange, getDuration } from "./range.ts";

/** Converts times into horizontal positions, and back. */
export interface TimeScale {
  /** Times shown. */
  readonly range: TimeRange;
  /** Width they are shown in, in pixels. */
  readonly width: number;
  /**
   * @param time - A time.
   * @returns Where it is, in pixels from the start of the range.
   */
  toX(time: number): number;
  /**
   * @param x - A position, in pixels from the start of the range.
   * @returns The time there.
   */
  toTime(x: number): number;
}

/**
 * Creates a linear scale.
 *
 * @param range - Times shown.
 * @param width - Width they are shown in, in pixels.
 * @returns The scale.
 * @throws TimelineUsageError when the range is empty, or the width is not positive and finite.
 */
export const createTimeScale = (range: TimeRange, width: number): TimeScale => {
  assertRange(range);
  if (!Number.isFinite(width) || width <= 0) {
    throw new TimelineUsageError(`${width} is not a positive width.`);
  }

  const duration = getDuration(range);

  return Object.freeze({
    range,
    width,
    toX: (time: number) => ((time - range.start) * width) / duration,
    toTime: (x: number) => range.start + (x * duration) / width,
  });
};
