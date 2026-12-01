import {
  defineTimelineFeature,
  itemType,
  type LayoutItemDefinition,
  layoutFeature,
  type LayoutTrackDefinition,
  type SizingTrackDefinition,
  trackType,
} from "@timeline/core";

/** Payload of a site, which recorders are at. */
export interface SiteData {
  readonly name: string;
}

/** Payload of a recorder. */
export interface RecorderData {
  readonly name: string;
  readonly siteId: string;
  readonly channels: number;
}

/** Payload of a recording, in progress until it is stopped. */
export interface RecordingData {
  readonly title: string;
  readonly startedAt: number;
  readonly stoppedAt?: number;
}

/** Payload of a reservation, made by the application's server. */
export interface ReservationData {
  readonly title: string;
  readonly from: number;
  readonly until: number;
}

/** Payload of a maintenance, during which a recorder is not available. */
export interface MaintenanceData {
  readonly from: number;
  readonly until: number;
}

/** Recorders, and what they hold. */
export const recordersFeature = defineTimelineFeature({
  name: "recorders",
  dependencies: [layoutFeature],
  trackTypes: {
    site: trackType<SiteData, LayoutTrackDefinition & SizingTrackDefinition>({
      layout: { height: 30 },
      sizing: { resizable: false },
    }),
    recorder: trackType<RecorderData, LayoutTrackDefinition & SizingTrackDefinition>({
      layout: {
        height: 64,
        padding: { top: 3, bottom: 3 },
        overlap: { mode: "share", allocation: "component", laneGap: 2, minLaneHeight: 18 },
      },
      sizing: { minHeight: 28, maxHeight: 180 },
    }),
  },
  itemTypes: {
    recording: itemType<RecordingData>({
      getExtent: ({ data: { startedAt, stoppedAt } }) =>
        stoppedAt === undefined
          ? { kind: "open", start: startedAt }
          : { kind: "interval", start: startedAt, end: stoppedAt },
    }),
    reservation: itemType<ReservationData>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.from, end: data.until }),
    }),
    maintenance: itemType<MaintenanceData, LayoutItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.from, end: data.until }),
      getLayout: () => ({ role: "background" }),
    }),
  },
});
