import { microseconds, type SubtitleTime } from "@subtitle/core";

/** Parses a SubRip timestamp into canonical microseconds. */
export const parseSrtTimestamp = (value: string): SubtitleTime | undefined => {
  const match = value.trim().match(/^(\d{1,3}):([0-5]\d):([0-5]\d)[,.](\d{1,3})$/);
  if (!match) return undefined;
  const [, hours, minutes, seconds, fraction] = match;
  const milliseconds = Number(fraction!.padEnd(3, "0"));
  return microseconds(
    ((Number(hours) * 60 * 60 + Number(minutes) * 60 + Number(seconds)) * 1_000 + milliseconds) *
      1_000,
  );
};

/** Prints canonical microseconds using the SubRip timestamp syntax. */
export const printSrtTimestamp = (value: SubtitleTime): string => {
  const milliseconds = Math.max(0, Math.round(Number(value) / 1_000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1_000);
  const remainder = milliseconds % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(remainder).padStart(3, "0")}`;
};
