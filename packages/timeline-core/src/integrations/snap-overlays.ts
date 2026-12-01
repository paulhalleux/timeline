import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { overlaysFeature, type OverlaySource } from "../features/overlays/overlays.ts";
import { snappingFeature, type SnappingState } from "../features/snapping/snapping.ts";

/** A line at each time snapped to. */
const guideSource: OverlaySource<TimelineCore<TimelineTrack, TimelineItem, SnappingState>> = {
  getOverlays: (timeline) =>
    timeline.getFeatureState("snapGuides").map(({ time, source }) => ({
      id: String(time),
      kind: "line",
      time,
      layer: "foreground",
      role: "snap",
      label: source,
    })),
};

/** Draws the times snapped to over the items. */
export const snapOverlaysFeature: TimelineFeature = defineTimelineFeature({
  name: "snapOverlays",
  dependencies: [snappingFeature, overlaysFeature],
  contributions: { overlaySources: { snaps: guideSource } },
});
