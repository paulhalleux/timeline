const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

/**
 * @param value - A whole number.
 * @param length - How many digits to write at least.
 * @returns The number, with zeros before it.
 */
const pad = (value: number, length = 2): string => String(value).padStart(length, "0");

/**
 * @param time - Milliseconds since an origin.
 * @returns The time, as a stopwatch shows it: `"1:05"`, `"1:00:05.250"`.
 */
export const formatElapsed = (time: number): string => {
  const total = Math.round(Math.abs(time));
  const sign = time < 0 && total > 0 ? "-" : "";
  const hours = Math.floor(total / HOUR);
  const minutes = Math.floor((total % HOUR) / MINUTE);
  const seconds = Math.floor((total % MINUTE) / SECOND);
  const fraction = total % SECOND === 0 ? "" : `.${pad(total % SECOND, 3)}`;
  const clock = hours > 0 ? `${hours}:${pad(minutes)}` : String(minutes);

  return `${sign}${clock}:${pad(seconds)}${fraction}`;
};

/**
 * @param duration - A length of time, in milliseconds.
 * @returns The duration in units people read: `"250 ms"`, `"1.5 s"`, `"2 h 30 min"`.
 */
export const formatMilliseconds = (duration: number): string => {
  const length = Math.abs(duration);
  if (length < SECOND) return `${Number(duration.toFixed(1))} ms`;
  if (length < MINUTE) return `${Number((duration / SECOND).toFixed(2))} s`;

  const minutes = Math.round(length / MINUTE);
  const parts: readonly (readonly [count: number, unit: string])[] = [
    [Math.floor(minutes / 1_440), "d"],
    [Math.floor((minutes % 1_440) / 60), "h"],
    [minutes % 60, "min"],
  ];

  const text = parts
    .filter(([count]) => count > 0)
    .map(([count, unit]) => `${count} ${unit}`)
    .join(" ");

  return duration < 0 ? `-${text}` : text;
};
