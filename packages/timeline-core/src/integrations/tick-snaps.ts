import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { snappingFeature, type SnapSource } from "../features/snapping/snapping.ts";
import { getTicks, viewportFeature, type ViewportTimeline } from "../features/viewport/viewport.ts";

/** Ticks of the range shown. */
const tickSource: SnapSource<ViewportTimeline> = {
  getCandidates: ({ range }, timeline) =>
    getTicks(timeline)
      .filter(({ time }) => time >= range.start && time <= range.end)
      .map(({ time }) => ({ time, source: "tick" })),
};

/** Snaps edits to the ticks of the axis. */
export const tickSnapsFeature: TimelineFeature = defineTimelineFeature({
  name: "tickSnaps",
  dependencies: [viewportFeature, snappingFeature],
  contributions: { snapSources: { ticks: tickSource } },
});
