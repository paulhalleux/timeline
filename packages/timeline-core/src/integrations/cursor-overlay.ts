import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { cursorFeature, type CursorState } from "../features/cursor/cursor.ts";
import { overlaysFeature, type OverlaySource } from "../features/overlays/overlays.ts";

/** A line at the cursor, if there is one. */
const cursorSource: OverlaySource<TimelineCore<TimelineTrack, TimelineItem, CursorState>> = {
  getOverlays: (timeline) => {
    const time = timeline.getFeatureState("cursor");

    return time === null
      ? []
      : [{ id: "cursor", kind: "line", time, layer: "foreground", role: "cursor" }];
  },
};

/** Draws the cursor over the items. */
export const cursorOverlayFeature: TimelineFeature = defineTimelineFeature({
  name: "cursorOverlay",
  dependencies: [cursorFeature, overlaysFeature],
  contributions: { overlaySources: { cursor: cursorSource } },
});
