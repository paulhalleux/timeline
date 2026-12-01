import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { getLayoutModel, type LayoutTimeline } from "../features/layout/layout.ts";
import { snappingFeature, type SnapSource } from "../features/snapping/snapping.ts";
import { findRowItems, viewFeature } from "../features/view/view.ts";
import { getTicks, type ViewportTimeline } from "../features/viewport/viewport.ts";

/** Starts and ends of the items shown. */
const itemSource: SnapSource<LayoutTimeline> = {
  getCandidates: ({ range, items }, timeline) => {
    const moving = new Set(items.map(({ id }) => id));

    return getLayoutModel(timeline).rows.flatMap((row) =>
      findRowItems(row, range)
        .filter(({ id }) => !moving.has(id))
        .flatMap(({ start, end }) => [...new Set([start, end])])
        .filter((time) => time >= range.start && time <= range.end)
        .map((time) => ({ time, source: "item", priority: 1 })),
    );
  },
};

/** Ticks of the axis. */
const tickSource: SnapSource<ViewportTimeline> = {
  getCandidates: ({ range }, timeline) =>
    getTicks(timeline)
      .filter(({ time }) => time >= range.start && time <= range.end)
      .map(({ time }) => ({ time, source: "tick" })),
};

/** Snaps edits to the starts and ends of the items shown, and to the ticks of the axis. */
export const standardSnapsFeature: TimelineFeature = defineTimelineFeature({
  name: "standardSnaps",
  dependencies: [viewFeature, snappingFeature],
  contributions: { snapSources: { items: itemSource, ticks: tickSource } },
});
