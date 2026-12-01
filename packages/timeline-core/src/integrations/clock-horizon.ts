import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { clockFeature, type ClockState } from "../features/clock/clock.ts";
import {
  contentFeature,
  type ContentOptions,
  type HorizonSource,
} from "../features/content/content.ts";

/** Open items extend to the current time, unless the application says how far. */
const clockHorizon: HorizonSource<
  TimelineCore<TimelineTrack, TimelineItem, ClockState, ContentOptions>
> = {
  getOpenEnd: (_, timeline) =>
    timeline.getOption("openEnd") ?? timeline.getFeatureState("now") ?? undefined,
};

/**
 * Makes open items extend to the current time.
 *
 * @remarks For what the clock itself observes, such as a recording in progress. What is observed later,
 * such as an execution polled from a server, extends to `openEnd` instead, which counts first.
 */
export const clockHorizonFeature: TimelineFeature = defineTimelineFeature({
  name: "clockHorizon",
  dependencies: [contentFeature, clockFeature],
  contributions: { horizonSources: { clock: clockHorizon } },
});
