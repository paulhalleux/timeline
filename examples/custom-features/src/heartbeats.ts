import {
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

/** Tells when recorders were last heard of. */
export interface HeartbeatSource {
  /**
   * @param listener - Called each time one is heard of.
   * @returns A function that stops listening.
   */
  subscribe(listener: (trackId: string, time: number) => void): () => void;
}

/** Options of {@link heartbeatsFeature}. */
export interface HeartbeatOptions {
  readonly heartbeats?: HeartbeatSource;
}

/** State {@link heartbeatsFeature} keeps. */
export interface HeartbeatState {
  /** When each track was last heard of, by id. */
  readonly lastHeard: Readonly<Record<string, number>>;
}

/** What heartbeats are read from. */
type HeartbeatTimeline = TimelineCore<TimelineTrack, TimelineItem, HeartbeatState>;

/** Items in progress extend to when their own track was last heard of. */
const heardHorizon: HorizonSource<HeartbeatTimeline> = {
  getOpenEnd: ({ trackId }, timeline) => timeline.getFeatureState("lastHeard")[trackId],
};

/** A line on each track, when it was last heard of. */
const heardSource: OverlaySource<HeartbeatTimeline> = {
  getOverlays: (timeline) =>
    Object.entries(timeline.getFeatureState("lastHeard")).map(([trackId, time]) => ({
      id: trackId,
      kind: "line",
      time,
      trackId,
      layer: "foreground",
      role: "heartbeat",
    })),
};

/** Heartbeats: how far items in progress extend, track by track, while the timeline is active. */
export const heartbeatsFeature = defineTimelineFeature({
  name: "heartbeats",
  dependencies: [contentFeature, overlaysFeature],
  options: featureOptions<HeartbeatOptions>(),
  state: {
    lastHeard: { initial: (): HeartbeatState["lastHeard"] => ({}), scope: "session" },
  },
  contributions: {
    horizonSources: { heartbeats: heardHorizon },
    overlaySources: { heartbeats: heardSource },
  },
  createTimeline: (timeline, { onActivate }) => {
    onActivate(() => {
      const stop = timeline.getOption("heartbeats")?.subscribe((trackId, time) => {
        timeline.setState("lastHeard", (current) => ({ ...current, [trackId]: time }));
      });

      return () => stop?.();
    });

    return {};
  },
});
