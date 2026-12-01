import {
  defineModel,
  defineTimelineFeature,
  featureOptions,
  type Model,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";

/**
 * A time annotated, on every track or on one.
 *
 * @typeParam Data - Payload.
 */
export interface TimelineMarker<Data = unknown> {
  /** Identity, unique among the markers. */
  readonly id: string;
  readonly time: number;
  /** Track it is on; every track without one. */
  readonly trackId?: string | undefined;
  /** Name people read. */
  readonly label?: string | undefined;
  readonly data?: Data;
}

/**
 * Computes markers beside the application's.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface MarkerSource<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param timeline - The timeline.
   * @returns Its markers.
   */
  getMarkers(timeline: Timeline): readonly TimelineMarker[];
}

/** Options of {@link markersFeature}. */
export interface MarkersOptions {
  /** The application's markers. */
  readonly markers?: readonly TimelineMarker[] | undefined;
  /** Markers features compute, by an id of their own. */
  readonly markerSources?: Readonly<Record<string, MarkerSource>> | undefined;
}

/** Members {@link markersFeature} adds to a timeline. */
export interface MarkersApi {
  /**
   * @returns Every marker, the application's first.
   */
  getMarkers(): readonly TimelineMarker[];
}

/** What markers are read from: any timeline. */
export type MarkersTimeline = TimelineCore<TimelineTrack, TimelineItem, object, MarkersOptions>;

/**
 * Reads the markers of a timeline.
 *
 * @param timeline - Any timeline.
 * @returns The markers; the same list until they change.
 */
export const getMarkers: Model<MarkersTimeline, readonly TimelineMarker[]> = defineModel(
  (timeline: MarkersTimeline) => [
    ...(timeline.getOption("markers") ?? []),
    ...Object.values(timeline.getOption("markerSources") ?? {}).flatMap((source) =>
      source.getMarkers(timeline),
    ),
  ],
);

/** Markers: times annotated. They take no part in layout. */
export const markersFeature: TimelineFeature<{
  readonly options: MarkersOptions;
  readonly api: MarkersApi;
}> = defineTimelineFeature({
  name: "markers",
  options: featureOptions<MarkersOptions>(),
  createTimeline: (timeline): MarkersApi => ({ getMarkers: () => getMarkers(timeline) }),
});
