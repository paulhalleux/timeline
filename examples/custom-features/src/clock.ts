import {
  type ContentOptions,
  contentFeature,
  defineTimelineFeature,
  featureOptions,
  type HorizonSource,
  type OverlaySource,
  overlaysFeature,
  type TimelineCore,
  type TimelineItem,
  type TimelineTrack,
} from "@timeline/core";

/** Where the time comes from. */
export interface Clock {
  now(): number;
  subscribe(listener: () => void): () => void;
}

/** Options of {@link clockFeature}. */
export interface ClockOptions {
  readonly clock?: Clock;
}

/** State {@link clockFeature} keeps. */
export interface ClockState {
  /** Last time the clock told; `null` until it does. */
  readonly now: number | null;
}

/** What the time is read from. */
type ClockTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  ClockState,
  ContentOptions & ClockOptions
>;

/** Items in progress extend to now. */
const nowHorizon: HorizonSource<ClockTimeline> = {
  getOpenEnd: (_, timeline) => timeline.getFeatureState("now") ?? undefined,
};

/** A line at now. */
const nowSource: OverlaySource<ClockTimeline> = {
  getOverlays: (timeline) => {
    const time = timeline.getFeatureState("now");

    return time === null
      ? []
      : [{ id: "now", kind: "line", time, layer: "foreground", role: "now" }];
  },
};

/** A clock, given by the application: items in progress follow it while the timeline is active. */
export const clockFeature = defineTimelineFeature({
  name: "clock",
  dependencies: [contentFeature, overlaysFeature],
  options: featureOptions<ClockOptions>(),
  state: { now: { initial: (): ClockState["now"] => null, scope: "session" } },
  contributions: {
    horizonSources: { clock: nowHorizon },
    overlaySources: { clock: nowSource },
  },
  createTimeline: (timeline, { onActivate }) => {
    onActivate(() => {
      const clock = timeline.getOption("clock");
      const follow = (): void => timeline.setState("now", clock?.now() ?? null);
      follow();

      return clock?.subscribe(follow) ?? (() => undefined);
    });

    return {};
  },
});
