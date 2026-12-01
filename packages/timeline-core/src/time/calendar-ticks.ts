import type { TimeRange } from "../core/records.ts";
import type { TimeTick } from "../core/time-adapter.ts";
import { getDecimalStep, TICK_LIMIT, type TickStep } from "./ticks.ts";
import { fromWallTime, toWallTime } from "./time-zone.ts";

const DAY = 86_400_000;

/** Units of calendars, whose length depends on where they start. */
type CalendarUnit = "day" | "month" | "year";

/** A distance in calendar units. */
interface CalendarSpan {
  readonly unit: CalendarUnit;
  readonly count: number;
}

/** A distance between major ticks, and between minor ones. */
interface CalendarStep {
  readonly major: CalendarSpan;
  readonly minor: CalendarSpan;
  /** How long the major one is at most. */
  readonly duration: number;
}

const CALENDAR_STEPS: readonly CalendarStep[] = [
  { major: { unit: "day", count: 1 }, minor: { unit: "day", count: 1 }, duration: DAY },
  { major: { unit: "day", count: 2 }, minor: { unit: "day", count: 1 }, duration: 2 * DAY },
  { major: { unit: "day", count: 7 }, minor: { unit: "day", count: 1 }, duration: 7 * DAY },
  { major: { unit: "month", count: 1 }, minor: { unit: "month", count: 1 }, duration: 31 * DAY },
  { major: { unit: "month", count: 3 }, minor: { unit: "month", count: 1 }, duration: 92 * DAY },
  { major: { unit: "year", count: 1 }, minor: { unit: "month", count: 3 }, duration: 366 * DAY },
];

/**
 * @param minimum - Shortest distance between major ticks.
 * @returns The shortest step that is not shorter.
 */
const getCalendarStep = (minimum: number): CalendarStep => {
  const step = CALENDAR_STEPS.find(({ duration }) => duration >= minimum);
  if (step !== undefined) return step;

  const { size, divisions } = getDecimalStep(minimum / (366 * DAY));
  const count = Math.max(1, Math.round(size));

  return {
    major: { unit: "year", count },
    minor: { unit: "year", count: Math.max(1, Math.round(count / divisions)) },
    duration: count * 366 * DAY,
  };
};

/**
 * @param month - A month, counted from January of year 0.
 * @returns When it starts on wall clocks.
 */
const getMonthStart = (month: number): number => {
  const start = new Date(0);
  start.setUTCFullYear(Math.floor(month / 12), ((month % 12) + 12) % 12, 1);

  return start.getTime();
};

/**
 * @param wall - A time of wall clocks.
 * @returns Its month, counted from January of year 0.
 */
const getMonth = (wall: number): number => {
  const date = new Date(wall);

  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

/**
 * @param wall - A time of wall clocks.
 * @param span - A span.
 * @returns The last multiple of the span that is not later. Weeks start on Mondays.
 */
const floorCalendar = (wall: number, { unit, count }: CalendarSpan): number => {
  if (unit === "day") {
    // The epoch is a Thursday.
    const offset = count === 7 ? 3 : 0;

    return (Math.floor((Math.floor(wall / DAY) + offset) / count) * count - offset) * DAY;
  }

  const months = unit === "year" ? count * 12 : count;

  return getMonthStart(Math.floor(getMonth(wall) / months) * months);
};

/**
 * @param wall - A multiple of a span.
 * @param span - The span.
 * @returns The next one.
 */
const getNextCalendar = (wall: number, { unit, count }: CalendarSpan): number =>
  unit === "day"
    ? wall + count * DAY
    : getMonthStart(getMonth(wall) + (unit === "year" ? count * 12 : count));

/**
 * Places ticks at boundaries of days, months or years, as a time zone has them.
 *
 * @param range - Where to place them.
 * @param minimum - Shortest distance between major ones.
 * @param timeZone - The time zone.
 * @param formats - Give the labels, by unit.
 * @returns The ticks, in order.
 */
export const getCalendarTicks = (
  range: TimeRange,
  minimum: number,
  timeZone: string | undefined,
  formats: Readonly<Record<CalendarUnit, (time: number) => string>>,
): readonly TimeTick[] => {
  const { major, minor } = getCalendarStep(minimum);
  const ticks: TimeTick[] = [];
  let wall = floorCalendar(toWallTime(range.start, timeZone), minor);

  while (ticks.length < TICK_LIMIT) {
    const time = fromWallTime(wall, timeZone);
    if (time > range.end) break;

    if (time >= range.start) {
      const isMajor = floorCalendar(wall, major) === wall;
      const label = formats[isMajor ? major.unit : minor.unit](time);
      ticks.push({ time, label, level: isMajor ? "major" : "minor" });
    }

    wall = getNextCalendar(wall, minor);
  }

  return ticks;
};

/**
 * Places ticks at multiples of a step within days, as a time zone has them.
 *
 * @param range - Where to place them.
 * @param step - The step, shorter than a day.
 * @param timeZone - The time zone.
 * @param formats - Give the labels: of times, and of the first one of a day.
 * @returns The ticks, in order.
 */
export const getClockTicks = (
  range: TimeRange,
  { size, divisions }: TickStep,
  timeZone: string | undefined,
  formats: Readonly<Record<"time" | "day", (time: number) => string>>,
): readonly TimeTick[] => {
  const minor = size / divisions;
  const ticks: TimeTick[] = [];
  // Clocks set back show the same times twice: a day more covers those before and after.
  const end = toWallTime(range.end, timeZone) + DAY;

  for (
    let wall = Math.ceil(toWallTime(range.start, timeZone) / minor) * minor;
    wall <= end && ticks.length < TICK_LIMIT;
    wall += minor
  ) {
    const time = fromWallTime(wall, timeZone);
    if (time > range.end) break;

    // A time that clocks set forward skip resolves to another one's.
    const previous = ticks.at(-1)?.time ?? -Infinity;
    if (time < range.start || time <= previous) continue;

    ticks.push({
      time,
      label: (wall % DAY === 0 ? formats.day : formats.time)(time),
      level: wall % size === 0 ? "major" : "minor",
    });
  }

  return ticks;
};
