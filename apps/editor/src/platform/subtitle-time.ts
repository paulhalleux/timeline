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
