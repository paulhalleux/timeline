import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { getLayoutModel, type LayoutTimeline } from "../features/layout/layout.ts";
import { snappingFeature, type SnapSource } from "../features/snapping/snapping.ts";
import { findRowItems, viewFeature } from "../features/view/view.ts";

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

/** Snaps edits to the starts and ends of the items shown. */
export const itemSnapsFeature: TimelineFeature = defineTimelineFeature({
  name: "itemSnaps",
  dependencies: [viewFeature, snappingFeature],
  contributions: { snapSources: { items: itemSource } },
});
