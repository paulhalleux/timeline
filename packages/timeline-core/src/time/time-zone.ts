const formatters = new Map<string | undefined, Intl.DateTimeFormat>();

/**
 * @param timeZone - An IANA time zone, or `undefined` for that of the environment.
 * @returns What tells the parts of its wall-clock times.
 */
const getFormatter = (timeZone: string | undefined): Intl.DateTimeFormat => {
  const formatter =
    formatters.get(timeZone) ??
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
  formatters.set(timeZone, formatter);

  return formatter;
};

/**
 * @param time - Milliseconds since the Unix epoch.
 * @param timeZone - An IANA time zone, or `undefined` for that of the environment.
 * @returns What its wall clocks show then, as if it were a UTC time.
 */
export const toWallTime = (time: number, timeZone?: string): number => {
  const parts = new Map(
    getFormatter(timeZone)
      .formatToParts(time)
      .map(({ type, value }) => [type, value] as const),
  );
  const read = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.get(type));
  const year = parts.get("era")?.startsWith("B") === true ? 1 - read("year") : read("year");

  const wall = new Date(0);
  wall.setUTCFullYear(year, read("month") - 1, read("day"));
  wall.setUTCHours(read("hour"), read("minute"), read("second"));

  return wall.getTime() + (((time % 1_000) + 1_000) % 1_000);
};

const DAY = 86_400_000;

/**
 * Inverts {@link toWallTime}.
 *
 * @param wall - What wall clocks show, as if it were a UTC time.
 * @param timeZone - An IANA time zone, or `undefined` for that of the environment.
 * @returns When they show it: the first time, when they do twice; the time after, when a change of
 * offset makes them skip it.
 */
export const fromWallTime = (wall: number, timeZone?: string): number => {
  const getOffset = (time: number): number => toWallTime(time, timeZone) - time;

  const before = wall - getOffset(wall - DAY);
  if (toWallTime(before, timeZone) === wall) return before;

  const after = wall - getOffset(wall + DAY);

  return toWallTime(after, timeZone) === wall ? after : before;
};

/** A day of a time zone, as long as its clocks make it. */
export interface CalendarDay {
  readonly start: number;
  readonly end: number;
  /** Day of the week: 1 for Monday, to 7 for Sunday. */
  readonly weekday: number;
}

/**
 * Lists the days of a time zone.
 *
 * @param range - A range, in milliseconds since the Unix epoch.
 * @param timeZone - An IANA time zone; that of the environment without it.
 * @returns The days that share some of it, whole.
 */
export const getCalendarDays = (
  { start, end }: { readonly start: number; readonly end: number },
  timeZone?: string,
): readonly CalendarDay[] => {
  const days: CalendarDay[] = [];
  let wall = Math.floor(toWallTime(start, timeZone) / DAY) * DAY;

  for (let from = fromWallTime(wall, timeZone); from < end;) {
    const until = fromWallTime(wall + DAY, timeZone);
    // The epoch is a Thursday.
    const weekday = ((((wall / DAY + 3) % 7) + 7) % 7) + 1;
    days.push({ start: from, end: until, weekday });
    wall += DAY;
    from = until;
  }

  return days;
};

/**
 * Moves a time by what wall clocks show: a day later is the same time of the next day, whether it is 23,
 * 24 or 25 hours later.
 *
 * @param time - Milliseconds since the Unix epoch.
 * @param delta - How far clocks move, in milliseconds.
 * @param timeZone - An IANA time zone; that of the environment without it.
 * @returns The time.
 */
export const addWallTime = (time: number, delta: number, timeZone?: string): number =>
  fromWallTime(toWallTime(time, timeZone) + delta, timeZone);
