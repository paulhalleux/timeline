import {
  defineTimelineFeature,
  featureOptions,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import { getDuration } from "../../time/index.ts";
import { clockFeature, type ClockState, type TickHandler } from "../clock/clock.ts";
import { type RangeHandler, type ViewportApi, viewportFeature } from "../viewport/viewport.ts";

/** Options of {@link followFeature}. */
export interface FollowOptions {
  /** Where the current time is kept in the range shown, from 0 to 1; 0.8 by default. */
  readonly followPosition?: number | undefined;
}

/** State {@link followFeature} keeps. */
export interface FollowState {
  /** Whether the range shown follows the current time. */
  readonly following: boolean;
}

/** Members {@link followFeature} adds to a timeline. */
export interface FollowApi {
  /**
   * @returns Whether the range shown follows the current time.
   */
  isFollowing(): boolean;
  /** Shows the current time, and follows it. */
  goLive(): void;
  /** Leaves the range shown where it is. */
  stopFollowing(): void;
}

/** What following is read from. */
type FollowTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  ClockState & FollowState,
  FollowOptions
> &
  ViewportApi;

/** Origin of the changes of range this feature makes. */
export const FOLLOW_ORIGIN = "follow";

const DEFAULT_POSITION = 0.8;

/**
 * Shows the current time, at its place in the range.
 *
 * @param timeline - A timeline.
 * @param now - The current time.
 */
const showNow = (timeline: FollowTimeline, now: number): void => {
  const position = timeline.getOption("followPosition") ?? DEFAULT_POSITION;
  const duration = getDuration(timeline.getRange());
  const start = now - duration * position;

  timeline.zoomTo({ start, end: start + duration }, { origin: FOLLOW_ORIGIN });
};

/** Moves the range shown with the current time. */
const followTicks: TickHandler<FollowTimeline> = {
  onTick: (now, timeline) => {
    if (timeline.getFeatureState("following")) showNow(timeline, now);
  },
};

/** Stops following when someone looks elsewhere. */
const stopWhenMoved: RangeHandler<FollowTimeline> = {
  onRangeChange: ({ kind, origin }, timeline) => {
    if (origin === FOLLOW_ORIGIN || !timeline.getFeatureState("following")) return;

    const now = timeline.getFeatureState("now");

    // Zooming in or out of what is live still looks at it.
    if (kind === "zoom" && now !== null) showNow(timeline, now);
    else timeline.setState("following", false);
  },
};

/**
 * Follow: the range shown moves with the current time, until someone looks elsewhere.
 *
 * @remarks Moving the range shown, in any way but zooming, stops following:
 * `goLive` starts again. The cursor and playback are not concerned.
 */
export const followFeature: TimelineFeature<{
  readonly state: FollowState;
  readonly options: FollowOptions;
  readonly api: FollowApi;
}> = defineTimelineFeature({
  name: "follow",
  dependencies: [viewportFeature, clockFeature],
  options: featureOptions<FollowOptions>(),
  state: { following: { initial: () => false, scope: "session" } },
  contributions: {
    tickHandlers: { follow: followTicks },
    rangeHandlers: { follow: stopWhenMoved },
  },
  createTimeline: (timeline): FollowApi => ({
    isFollowing: () => timeline.getFeatureState("following"),
    goLive: () => {
      timeline.batch(() => {
        timeline.setState("following", true);
        const now = timeline.getFeatureState("now");
        if (now !== null) showNow(timeline, now);
      });
    },
    stopFollowing: () => timeline.setState("following", false),
  }),
});
