import {
  defineTimelineFeature,
  itemType,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  trackType,
} from "../../core/index.ts";

/** Payload of the `track` type. */
export interface TrackData {
  /** Name people read. */
  readonly label: string;
  /** Id of the track it is nested in, for an application that gives `getTrackParent` so. */
  readonly parentId?: string | undefined;
}

/** Declares a generic track type, `track`, for applications that need none of their own. */
export const tracksFeature: TimelineFeature<{
  readonly track: TimelineTrack<"track", TrackData>;
}> = defineTimelineFeature({
  name: "tracks",
  trackTypes: { track: trackType<TrackData>() },
});

/** Payload of the `interval` type. */
export interface IntervalData {
  readonly start: number;
  /** When it ends; an interval without an end is open. */
  readonly end?: number | undefined;
  /** Name people read. */
  readonly label?: string | undefined;
}

/** Declares a generic item type, `interval`, finite or open. */
export const intervalsFeature: TimelineFeature<{
  readonly item: TimelineItem<"interval", IntervalData>;
}> = defineTimelineFeature({
  name: "intervals",
  itemTypes: {
    interval: itemType<IntervalData>({
      getExtent: ({ data: { start, end } }) =>
        end === undefined ? { kind: "open", start } : { kind: "interval", start, end },
    }),
  },
});

/** Payload of the `point` type. */
export interface PointData {
  readonly time: number;
  /** Name people read. */
  readonly label?: string | undefined;
}

/** Declares a generic item type, `point`, such as a milestone. */
export const pointsFeature: TimelineFeature<{
  readonly item: TimelineItem<"point", PointData>;
}> = defineTimelineFeature({
  name: "points",
  itemTypes: {
    point: itemType<PointData>({ getExtent: ({ data }) => ({ kind: "point", time: data.time }) }),
  },
});
