import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { cursorFeature, type CursorState } from "../features/cursor/cursor.ts";
import { snappingFeature, type SnapSource } from "../features/snapping/snapping.ts";

/** The cursor, if there is one. */
const cursorSource: SnapSource<TimelineCore<TimelineTrack, TimelineItem, CursorState>> = {
  getCandidates: (_, timeline) => {
    const time = timeline.getFeatureState("cursor");

    return time === null ? [] : [{ time, source: "cursor", priority: 2 }];
  },
};

/** Snaps edits to the cursor. */
export const cursorSnapsFeature: TimelineFeature = defineTimelineFeature({
  name: "cursorSnaps",
  dependencies: [cursorFeature, snappingFeature],
  contributions: { snapSources: { cursor: cursorSource } },
});
