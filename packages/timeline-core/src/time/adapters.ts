import type { TimeRange } from "../core/records.ts";
import type { TimeAdapter } from "../core/time-adapter.ts";
import { getCalendarTicks, getClockTicks } from "./calendar-ticks.ts";
import { formatElapsed, formatMilliseconds } from "./format.ts";
import { getDuration } from "./range.ts";
import { getDecimalStep, getLinearTicks, type TickStep } from "./ticks.ts";
import { fromWallTime, toWallTime } from "./time-zone.ts";

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const CLOCK_STEPS: readonly TickStep[] = [
  { size: SECOND, divisions: 5 },
  { size: 2 * SECOND, divisions: 4 },
  { size: 5 * SECOND, divisions: 5 },
  { size: 10 * SECOND, divisions: 5 },
  { size: 15 * SECOND, divisions: 3 },
  { size: 30 * SECOND, divisions: 3 },
  { size: MINUTE, divisions: 4 },
  { size: 2 * MINUTE, divisions: 4 },
  { size: 5 * MINUTE, divisions: 5 },
  { size: 10 * MINUTE, divisions: 5 },
  { size: 15 * MINUTE, divisions: 3 },
  { size: 30 * MINUTE, divisions: 3 },
  { size: HOUR, divisions: 4 },
  { size: 2 * HOUR, divisions: 4 },
  { size: 3 * HOUR, divisions: 3 },
  { size: 6 * HOUR, divisions: 6 },
  { size: 12 * HOUR, divisions: 4 },
];

/**
 * @param range - A range.
 * @param maxCount - Most major ticks to give in it.
 * @returns Shortest distance between them.
 */
const getMinimumStep = (range: TimeRange, maxCount: number): number =>
  getDuration(range) / Math.max(1, maxCount);

/**
 * @param minimum - Shortest distance between major ticks.
 * @returns The shortest step of clocks that is not shorter, if any.
 */
const findClockStep = (minimum: number): TickStep | undefined =>
  CLOCK_STEPS.find(({ size }) => size >= minimum);

/**
 * @param value - A number.
 * @returns The number, without the digits errors of computation add.
 */
const formatNumber = (value: number): string => String(Number(value.toPrecision(12)));

/**
 * Plain numbers, in any unit.
 *
 * @param options - Name of the unit; `"number"` by default.
 * @returns The adapter.
 */
export const numericTime = ({ unit = "number" }: { readonly unit?: string } = {}): TimeAdapter => ({
  unit,
  defaultDuration: 100,
  minDuration: 1e-6,
  format: formatNumber,
  formatDuration: formatNumber,
  getTicks: (range, maxCount) =>
    getLinearTicks(range, getDecimalStep(getMinimumStep(range, maxCount)), formatNumber),
});

/**
 * Milliseconds since an origin, such as the start of an execution.
 *
 * @returns The adapter.
 */
export const elapsedMilliseconds = (): TimeAdapter => ({
  unit: "ms",
  defaultDuration: MINUTE,
  minDuration: 1,
  format: formatElapsed,
  formatDuration: formatMilliseconds,
  getTicks: (range, maxCount) => {
    const minimum = getMinimumStep(range, maxCount);
    if (minimum < SECOND) return getLinearTicks(range, getDecimalStep(minimum), formatElapsed);

    const { size, divisions } = getDecimalStep(minimum / HOUR);
    const step = findClockStep(minimum) ?? { size: size * HOUR, divisions };

    return getLinearTicks(range, step, formatElapsed);
  },
});

/** Options of {@link epochMilliseconds}. */
export interface EpochMillisecondsOptions {
  /** An IANA time zone; that of the environment by default. */
  readonly timeZone?: string;
  /** A language, as a BCP 47 tag; that of the environment by default. */
  readonly locale?: string;
  /** What edits and the cursor are rounded to, as clocks show it, in milliseconds, such as a quarter. */
  readonly quantum?: number;
}

/**
 * Milliseconds since the Unix epoch, shown in a time zone.
 *
 * @param options - The time zone and the language.
 * @returns The adapter. Its ticks are at wall-clock boundaries: a day is as long as its time zone
 * makes it.
 */
export const epochMilliseconds = ({
  timeZone,
  locale,
  quantum,
}: EpochMillisecondsOptions = {}): TimeAdapter => {
  const quantize = (time: number, step: number): number => {
    const wall = toWallTime(time, timeZone);
    const rounded = Math.round(wall / step) * step;
    const sameOffset = time + rounded - wall;

    // Clocks show some times twice: the nearest one is meant.
    return toWallTime(sameOffset, timeZone) === rounded
      ? sameOffset
      : fromWallTime(rounded, timeZone);
  };
  const createFormat = (parts: Intl.DateTimeFormatOptions): ((time: number) => string) => {
    const formatter = new Intl.DateTimeFormat(locale, { ...parts, timeZone, hourCycle: "h23" });

    return (time) => formatter.format(time);
  };

  const clock = createFormat({ hour: "2-digit", minute: "2-digit" });
  const seconds = createFormat({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const milliseconds = createFormat({
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
  });
  const day = createFormat({ day: "numeric", month: "short" });
  const month = createFormat({ month: "short", year: "numeric" });
  const year = createFormat({ year: "numeric" });

  return {
    unit: "ms",
    defaultDuration: DAY,
    minDuration: 1,
    ...(quantum === undefined ? {} : { quantize: (time: number) => quantize(time, quantum) }),
    format: createFormat({
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    formatDuration: formatMilliseconds,
    getTicks: (range, maxCount) => {
      const minimum = getMinimumStep(range, maxCount);
      if (minimum < SECOND) return getLinearTicks(range, getDecimalStep(minimum), milliseconds);

      const step = findClockStep(minimum);

      return step === undefined
        ? getCalendarTicks(range, minimum, timeZone, { day, month, year })
        : getClockTicks(range, step, timeZone, {
            time: step.size < MINUTE ? seconds : clock,
            day,
          });
    },
  };
};
