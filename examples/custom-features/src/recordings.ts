import {
  defineTimelineFeature,
  itemType,
  type LayoutItemDefinition,
  layoutFeature,
  type LayoutTrackDefinition,
  trackType,
} from "@timeline/core";

/** Payload of a recorder. */
export interface RecorderData {
  readonly name: string;
  readonly channels: number;
}

/** Payload of a recording. */
export interface RecordingData {
  readonly startedAt: number;
  /** When it stopped; one that did not goes on. */
  readonly stoppedAt?: number;
}

/** Payload of a maintenance, during which a recorder cannot be used. */
export interface MaintenanceData {
  readonly from: number;
  readonly until: number;
}

/** Declares recorders and what they hold: types of records, with how they are laid out. */
export const recordingsFeature = defineTimelineFeature({
  name: "recordings",
  dependencies: [layoutFeature],
  trackTypes: {
    recorder: trackType<RecorderData, LayoutTrackDefinition>({
      layout: { height: 72, overlap: { mode: "share", allocation: "component" } },
    }),
  },
  itemTypes: {
    recording: itemType<RecordingData>({
      getExtent: ({ data: { startedAt, stoppedAt } }) =>
        stoppedAt === undefined
          ? { kind: "open", start: startedAt }
          : { kind: "interval", start: startedAt, end: stoppedAt },
    }),
    maintenance: itemType<MaintenanceData, LayoutItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.from, end: data.until }),
      getLayout: () => ({ role: "background" }),
    }),
  },
});
