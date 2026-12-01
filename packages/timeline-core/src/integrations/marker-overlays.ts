import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { getMarkers, markersFeature, type MarkersTimeline } from "../features/markers/markers.ts";
import { overlaysFeature, type OverlaySource } from "../features/overlays/overlays.ts";

/** A line at each marker. */
const markerSource: OverlaySource<MarkersTimeline> = {
  getOverlays: (timeline) =>
    getMarkers(timeline).map(({ id, time, trackId, label }) => ({
      id,
      kind: "line",
      time,
      trackId,
      label,
      layer: "foreground",
      role: "marker",
    })),
};

/** Draws the markers over the items. */
export const markerOverlaysFeature: TimelineFeature = defineTimelineFeature({
  name: "markerOverlays",
  dependencies: [markersFeature, overlaysFeature],
  contributions: { overlaySources: { markers: markerSource } },
});
