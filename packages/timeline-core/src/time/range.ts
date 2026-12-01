import { TimelineUsageError } from "../core/errors.ts";
import type { TimeRange } from "../core/records.ts";

/** Bounds a range must keep to. */
export interface RangeLimits {
  /** Earliest time it can show. */
  readonly min?: number | undefined;
  /** Latest time it can show. */
  readonly max?: number | undefined;
  /** Shortest it can be. */
  readonly minDuration?: number | undefined;
  /** Longest it can be. */
  readonly maxDuration?: number | undefined;
}

/**
 * @param range - A range.
 * @returns What is wrong with it, if anything: a range is finite, and not empty.
 */
export const describeInvalidRange = ({ start, end }: TimeRange): string | undefined =>
  Number.isFinite(start) && Number.isFinite(end) && end > start
    ? undefined
    : `[${start}, ${end}) is not a finite range with some duration.`;

/**
 * @param range - A range.
 * @throws TimelineUsageError when it is not finite, or empty.
 */
export const assertRange = (range: TimeRange): void => {
  const problem = describeInvalidRange(range);
  if (problem !== undefined) throw new TimelineUsageError(problem);
};

/**
 * @param range - A range.
 * @returns How long it is.
 */
export const getDuration = ({ start, end }: TimeRange): number => end - start;

/**
 * @param left - A range.
 * @param right - Another.
 * @returns Whether they are the same.
 */
export const isSameRange = (left: TimeRange, right: TimeRange): boolean =>
  left.start === right.start && left.end === right.end;

/**
 * @param left - A half-open range.
 * @param right - Another.
 * @returns The time they share; `undefined` when there is none, as when they only touch.
 */
export const intersectRanges = (left: TimeRange, right: TimeRange): TimeRange | undefined => {
  const start = Math.max(left.start, right.start);
  const end = Math.min(left.end, right.end);

  return start < end ? { start, end } : undefined;
};

/**
 * @param range - A range.
 * @param delta - How far to move it.
 * @returns The range moved.
 */
export const panRange = ({ start, end }: TimeRange, delta: number): TimeRange => ({
  start: start + delta,
  end: end + delta,
});

/**
 * Changes how long a range is.
 *
 * @param range - A range.
 * @param factor - What to multiply its duration by: below 1 zooms in, above 1 zooms out.
 * @param anchor - The time that stays at the same place in the range.
 * @returns The range zoomed.
 * @throws TimelineUsageError when the factor is not positive and finite.
 */
export const zoomRange = (range: TimeRange, factor: number, anchor: number): TimeRange => {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new TimelineUsageError(`${factor} is not a positive zoom factor.`);
  }

  return {
    start: anchor - (anchor - range.start) * factor,
    end: anchor + (range.end - anchor) * factor,
  };
};

/**
 * Brings a range within limits: its duration first, then its position.
 *
 * @param range - A range.
 * @param limits - The limits.
 * @param anchor - The time that stays in place when the duration changes; the middle by default.
 * @returns The range within limits; the same one when it is already.
 */
export const clampRange = (
  range: TimeRange,
  limits: RangeLimits,
  anchor: number = (range.start + range.end) / 2,
): TimeRange => {
  const { min = -Infinity, max = Infinity, minDuration = 0, maxDuration = Infinity } = limits;
  const duration = getDuration(range);
  const allowed = Math.min(Math.max(duration, minDuration), maxDuration, max - min);
  const resized = allowed === duration ? range : zoomRange(range, allowed / duration, anchor);

  if (resized.start < min) return { start: min, end: min + allowed };
  if (resized.end > max) return { start: max - allowed, end: max };

  return resized;
};

/**
 * Computes the range showing an extent.
 *
 * @param extent - What to show. It may be empty, as a single point.
 * @param padding - Space on each side, as a share of the extent.
 * @param emptyDuration - How long the range is around an empty extent.
 * @returns The range.
 */
export const fitRange = (extent: TimeRange, padding: number, emptyDuration: number): TimeRange => {
  const duration = getDuration(extent);
  const space = duration > 0 ? duration * padding : emptyDuration / 2;

  return { start: extent.start - space, end: extent.end + space };
};
