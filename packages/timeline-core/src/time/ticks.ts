import type { TimeRange } from "../core/records.ts";
import type { TimeTick } from "../core/time-adapter.ts";

/** A distance between major ticks, and how many parts minor ones divide it into. */
export interface TickStep {
  readonly size: number;
  readonly divisions: number;
}

/** Most ticks given, whatever is asked. */
export const TICK_LIMIT = 2_000;

/**
 * @param minimum - Shortest distance between major ticks.
 * @returns The shortest step of 1, 2 or 5 times a power of ten that is not shorter.
 */
export const getDecimalStep = (minimum: number): TickStep => {
  const power = 10 ** Math.floor(Math.log10(minimum));
  if (power >= minimum) return { size: power, divisions: 5 };
  if (power * 2 >= minimum) return { size: power * 2, divisions: 4 };
  if (power * 5 >= minimum) return { size: power * 5, divisions: 5 };

  return { size: power * 10, divisions: 5 };
};

/**
 * Places ticks at multiples of a step.
 *
 * @param range - Where to place them.
 * @param step - The step.
 * @param format - Gives their labels.
 * @returns The ticks, in order.
 */
export const getLinearTicks = (
  range: TimeRange,
  { size, divisions }: TickStep,
  format: (time: number) => string,
): readonly TimeTick[] => {
  const minor = size / divisions;
  const ticks: TimeTick[] = [];

  for (let index = Math.ceil(range.start / minor - 1e-9); ticks.length < TICK_LIMIT; index += 1) {
    // Computed from the index, so that errors do not add up; adding 0 makes 0 of -0.
    const time = minor < 1 ? index / (divisions / size) + 0 : index * minor + 0;
    if (time > range.end) break;

    ticks.push({ time, label: format(time), level: index % divisions === 0 ? "major" : "minor" });
  }

  return ticks;
};
