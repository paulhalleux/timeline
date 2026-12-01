import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { getLayoutItem, layoutFeature, type LayoutTimeline } from "../features/layout/layout.ts";
import { selectionFeature, type SelectionRule } from "../features/selection/selection.ts";

/** Lets every item be selected but those of the background. */
const backgroundRule: SelectionRule<LayoutTimeline> = {
  isSelectable: (item, timeline) => getLayoutItem(timeline, item).role !== "background",
};

/** Keeps items of the background from being selected. */
export const layoutSelectionFeature: TimelineFeature = defineTimelineFeature({
  name: "layoutSelection",
  dependencies: [layoutFeature, selectionFeature],
  contributions: { selectionRules: { background: backgroundRule } },
});
