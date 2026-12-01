import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { overlaysFeature, type OverlaySource } from "../features/overlays/overlays.ts";
import { selectionFeature, type SelectionState } from "../features/selection/selection.ts";

/** The region of time selected, if one is. */
const selectionSource: OverlaySource<TimelineCore<TimelineTrack, TimelineItem, SelectionState>> = {
  getOverlays: (timeline) => {
    const { range } = timeline.getFeatureState("selection");
    if (range === undefined) return [];

    const tracks: readonly (string | undefined)[] = range.tracks ?? [undefined];

    return tracks.map((trackId) => ({
      id: trackId ?? "",
      kind: "range",
      range: range.time,
      trackId,
      layer: "background",
      role: "selection",
    }));
  },
};

/** Draws the selected region of time below the items. */
export const selectionOverlayFeature: TimelineFeature = defineTimelineFeature({
  name: "selectionOverlay",
  dependencies: [selectionFeature, overlaysFeature],
  contributions: { overlaySources: { selection: selectionSource } },
});
