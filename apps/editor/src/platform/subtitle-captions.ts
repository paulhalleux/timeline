import type { SubtitleCue } from "@subtitle/core";

import { subtitleCueText, subtitleTimeToMilliseconds } from "./subtitle-time";

const vttTimestamp = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const remainder = value % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(remainder).padStart(3, "0")}`;
};

/** Creates a data URL exposing canonical cues as an accessible WebVTT track. */
export const createCueTrackUrl = (cues: readonly SubtitleCue[]): string => {
  const blocks = cues.map((cue, index) =>
    [
      String(index + 1),
      `${vttTimestamp(subtitleTimeToMilliseconds(cue.timing.start))} --> ${vttTimestamp(subtitleTimeToMilliseconds(cue.timing.end))}`,
      subtitleCueText(cue),
    ].join("\n"),
  );
  return `data:text/vtt;charset=utf-8,${encodeURIComponent(`WEBVTT\n\n${blocks.join("\n\n")}\n`)}`;
};
