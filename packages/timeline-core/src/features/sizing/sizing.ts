import {
  type ContentChange,
  defineTimelineFeature,
  featureOptions,
  featureType,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type TimelineCore,
  type DefinitionOptions,
} from "../../core/index.ts";
import { layoutFeature } from "../layout/layout.ts";
import type { TrackLayoutRule, TrackResizer } from "../layout/types.ts";

/** How the height of a track can be changed. */
export interface TrackSizing {
  /** Whether it can be; `true` by default. */
  readonly resizable?: boolean;
  /** Least height; 16 by default. */
  readonly minHeight?: number;
  /** Most height. */
  readonly maxHeight?: number;
}

/** Members sizing reads from track type definitions. */
export interface SizingTrackDefinition {
  /** How the height of tracks of the type can be changed. */
  readonly sizing?: TrackSizing | undefined;
}

/** Options of {@link sizingFeature}. */
export interface SizingOptions {
  /** How the height of tracks can be changed, when their type does not say it. */
  readonly defaultTrackSizing?: TrackSizing | undefined;
}

/** State {@link sizingFeature} keeps. */
export interface SizingState {
  /** Heights asked for, by track; those left out have the height of their layout. */
  readonly trackHeights: Readonly<Record<string, number>>;
}

/** Members {@link sizingFeature} adds to a timeline. */
export interface SizingApi {
  /**
   * @param trackId - Track id.
   * @param height - Height to ask for, in pixels, brought within what its sizing lets it be. A track
   * takes more when its items need more.
   */
  setTrackHeight(trackId: string, height: number): void;
  /**
   * @param trackId - Track to give back the height of its layout.
   */
  resetTrackHeight(trackId: string): void;
}

/** What sizing is read from. */
type SizingTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  SizingState,
  SizingOptions & DefinitionOptions<SizingTrackDefinition>
>;

const DEFAULT_MIN_HEIGHT = 16;

/**
 * @param timeline - A timeline.
 * @param track - A track.
 * @returns How its height can be changed.
 */
const getSizing = (timeline: SizingTimeline, { type }: TimelineTrack): TrackSizing => ({
  ...timeline.getOption("defaultTrackSizing"),
  ...timeline.getOption("trackTypes")[type]?.sizing,
});

/** Gives tracks the height asked for. */
const heightRule: TrackLayoutRule<SizingTimeline> = {
  getLayout: (track, timeline) => {
    const asked = timeline.getFeatureState("trackHeights")[track.id];
    if (asked === undefined) return undefined;

    const { minHeight = DEFAULT_MIN_HEIGHT, maxHeight = Infinity } = getSizing(timeline, track);

    return { height: Math.min(Math.max(asked, minHeight), maxHeight) };
  },
};

/**
 * Asks for the height of a track.
 *
 * @param timeline - A timeline.
 * @param trackId - The track.
 * @param height - The height; `undefined` for that of its layout.
 */
const setHeight = (timeline: SizingTimeline, trackId: string, height: number | undefined): void => {
  timeline.setState("trackHeights", (current) => {
    const { [trackId]: _previous, ...others } = current;

    return Object.freeze(height === undefined ? others : { ...others, [trackId]: height });
  });
};

/** Lets renderers offer to change heights. */
const heightResizer: TrackResizer<SizingTimeline> = {
  canResize: (track, timeline) => getSizing(timeline, track).resizable ?? true,
  resize: ({ id }, height, timeline) => setHeight(timeline, id, height),
};

/**
 * Forgets tracks that no longer exist.
 *
 * @param heights - The heights.
 * @param change - A change of content.
 * @returns The heights, without those of removed tracks.
 */
const forgetRemoved = (
  heights: SizingState["trackHeights"],
  { previous, current }: ContentChange,
): SizingState["trackHeights"] => {
  const entries = Object.entries(heights);
  const kept = entries.filter(([id]) => !previous.tracksById.has(id) || current.tracksById.has(id));

  return kept.length === entries.length ? heights : Object.freeze(Object.fromEntries(kept));
};

/** Sizing: heights of tracks changed by hand. */
export const sizingFeature: TimelineFeature<{
  readonly state: SizingState;
  readonly options: SizingOptions;
  readonly api: SizingApi;
  readonly trackDefinition: SizingTrackDefinition;
}> = defineTimelineFeature({
  name: "sizing",
  dependencies: [layoutFeature],
  options: featureOptions<SizingOptions>(),
  trackDefinition: featureType<SizingTrackDefinition>(),
  state: {
    trackHeights: {
      initial: (): SizingState["trackHeights"] => Object.freeze({}),
      scope: "view",
      check: (heights) =>
        Object.values(heights).every((height) => Number.isFinite(height) && height >= 0)
          ? undefined
          : "Heights must be finite and not negative.",
      reconcile: forgetRemoved,
    },
  },
  contributions: {
    trackLayoutRules: { sizing: heightRule },
    trackResizers: { sizing: heightResizer },
  },
  createTimeline: (timeline): SizingApi => ({
    setTrackHeight: (trackId, height) => setHeight(timeline, trackId, height),
    resetTrackHeight: (trackId) => setHeight(timeline, trackId, undefined),
  }),
});
