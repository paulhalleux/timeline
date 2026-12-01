import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { getMarkers, markersFeature, type MarkersTimeline } from "../features/markers/markers.ts";
import { snappingFeature, type SnapSource } from "../features/snapping/snapping.ts";

/** The markers. */
const markerSource: SnapSource<MarkersTimeline> = {
  getCandidates: (_, timeline) =>
    getMarkers(timeline).map(({ time }) => ({ time, source: "marker", priority: 2 })),
};

/** Snaps edits to the markers. */
export const markerSnapsFeature: TimelineFeature = defineTimelineFeature({
  name: "markerSnaps",
  dependencies: [markersFeature, snappingFeature],
  contributions: { snapSources: { markers: markerSource } },
});
