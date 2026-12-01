import { defineTimelineFeature, type TimelineFeature } from "../core/index.ts";
import { clockFeature, type ClockTimeline } from "../features/clock/clock.ts";
import { overlaysFeature, type OverlaySource } from "../features/overlays/overlays.ts";

/** A line at the current time. */
const nowSource: OverlaySource<ClockTimeline> = {
  getOverlays: (timeline) => {
    const time = timeline.getFeatureState("now");

    return time === null
      ? []
      : [{ id: "now", kind: "line", time, layer: "foreground", role: "now" }];
  },
};

/** Draws the current time over the items. */
export const clockOverlayFeature: TimelineFeature = defineTimelineFeature({
  name: "clockOverlay",
  dependencies: [clockFeature, overlaysFeature],
  contributions: { overlaySources: { now: nowSource } },
});
