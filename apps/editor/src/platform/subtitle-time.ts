import {
  cueContentToPlainText,
  microseconds,
  type SubtitleCue,
  type SubtitleTime,
} from "@subtitle/core";

/** Converts canonical microseconds to timeline milliseconds. */
export const subtitleTimeToMilliseconds = (value: SubtitleTime): number => Number(value) / 1_000;

/** Converts timeline milliseconds to canonical microseconds. */
export const millisecondsToSubtitleTime = (value: number): SubtitleTime =>
  microseconds(value * 1_000);

/** Returns plain editable text for one canonical cue. */
export const subtitleCueText = (cue: SubtitleCue): string =>
  cueContentToPlainText(cue.payload.content);

/** Formats timeline milliseconds as `HH:MM:SS.mmm`. */
export const formatTimelineTime = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const remainder = value % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(remainder).padStart(3, "0")}`;
};
