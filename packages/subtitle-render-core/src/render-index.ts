import { containsTime, type SubtitleDocument, type SubtitleTime } from "@subtitle/core";

import type { ActiveSubtitleCue, SubtitleDocumentChange } from "./render-types";

/** Efficient deterministic active-cue lookup structure. */
export interface SubtitleRenderIndex {
  query(time: SubtitleTime): readonly ActiveSubtitleCue[];
  update(document: SubtitleDocument, change: SubtitleDocumentChange): SubtitleRenderIndex;
}

/** Builds a sorted active-cue index for random seeks and forward playback. */
export const createSubtitleRenderIndex = (document: SubtitleDocument): SubtitleRenderIndex => {
  const entries = document.tracks
    .flatMap((track, trackIndex) =>
      track.cues.map((cue, cueIndex) => ({
        cue,
        trackId: track.id,
        trackIndex,
        cueIndex,
      })),
    )
    .sort(
      (left, right) =>
        left.cue.timing.start - right.cue.timing.start ||
        left.trackIndex - right.trackIndex ||
        left.cueIndex - right.cueIndex,
    );

  return {
    query(time) {
      let low = 0;
      let high = entries.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (entries[middle]!.cue.timing.start <= time) low = middle + 1;
        else high = middle;
      }
      const active: ActiveSubtitleCue[] = [];
      for (let index = low - 1; index >= 0; index--) {
        const entry = entries[index]!;
        if (containsTime(entry.cue.timing, time)) active.push(entry);
      }
      active.sort(
        (left, right) => left.trackIndex - right.trackIndex || left.cueIndex - right.cueIndex,
      );
      return Object.freeze(active);
    },
    update(nextDocument, change) {
      const structural =
        change.addedCueIds.length > 0 ||
        change.removedCueIds.length > 0 ||
        change.timingChangedCueIds.length > 0;
      return structural || nextDocument !== document
        ? createSubtitleRenderIndex(nextDocument)
        : this;
    },
  };
};
