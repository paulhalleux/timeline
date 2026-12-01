import type { TimeRange } from "./records.ts";

/** A labeled major or minor time-axis tick. */
export interface TimeTick {
  readonly time: number;
  readonly label: string;
  readonly level: "major" | "minor";
}

/** Presents a timeline's time unit, and rounds to the times its domain allows. */
export interface TimeAdapter {
  /** Name of the unit every coordinate of the timeline is in, such as `"ms"`. */
  readonly unit: string;
  /** Length of the range shown when there is nothing to fit. */
  readonly defaultDuration: number;
  /** Shortest range that can be shown. */
  readonly minDuration: number;
  /** How much of the unit a second is, for playback; 1000, as for milliseconds, without it. */
  readonly unitsPerSecond?: number;
  /**
   * @param time - A time.
   * @returns What people read for it.
   */
  format(time: number): string;
  /**
   * @param duration - A length of time.
   * @returns What people read for it.
   */
  formatDuration(duration: number): string;
  /**
   * @param range - A range.
   * @param maxCount - Most major ticks to give.
   * @returns The ticks within the range, in order.
   */
  getTicks(range: TimeRange, maxCount: number): readonly TimeTick[];
  /**
   * @param time - A time.
   * @returns The nearest time the domain allows, such as a frame boundary.
   */
  quantize?(time: number): number;
}
