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
export const toWallTime = (time: number, timeZone: string | undefined): number => {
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
export const fromWallTime = (wall: number, timeZone: string | undefined): number => {
  const getOffset = (time: number): number => toWallTime(time, timeZone) - time;

  const before = wall - getOffset(wall - DAY);
  if (toWallTime(before, timeZone) === wall) return before;

  const after = wall - getOffset(wall + DAY);

  return toWallTime(after, timeZone) === wall ? after : before;
};
