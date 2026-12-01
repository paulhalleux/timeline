import {
  type ContentOptions,
  defineTimelineFeature,
  type EditConstraint,
  editingFeature,
  type EditingItemDefinition,
  type EditingTrackDefinition,
  getItemExtent,
  itemType,
  limitOverlaps,
  type LayoutItemDefinition,
  layoutFeature,
  type LayoutTrackDefinition,
  refuse,
  type SizingTrackDefinition,
  type TimelineCore,
  type TimelineDraft,
  type TimelineItem,
  type TimelineTrack,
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

type Reservation = TimelineItem<string, ReservationData>;

/** Shortest reservation. */
const SHORTEST = 5 * 60_000;

/**
 * Changes when a reservation is.
 *
 * @param draft - The records.
 * @param item - The reservation.
 * @param times - When it is.
 * @throws TimelineMutationError when it would be too short.
 */
const setTimes = (
  draft: TimelineDraft,
  { id, data }: Reservation,
  times: Partial<Pick<ReservationData, "from" | "until">>,
): void => {
  const next = { ...data, ...times };
  if (next.until - next.from < SHORTEST) {
    refuse({
      code: "TOO_SHORT",
      message: "A reservation lasts 5 minutes at least.",
      severity: "error",
      item: id,
    });
  }

  draft.updateItem(id, { data: next });
};

/** What constraints read. */
type RecorderTimeline = TimelineCore<TimelineTrack, TimelineItem, object, ContentOptions>;

/**
 * @param item - An item.
 * @returns Whether it takes a channel of its recorder.
 */
const takesChannel = ({ type }: TimelineItem): boolean => type !== "maintenance";

/** A reservation is not made while its recorder is under maintenance. */
const availability: EditConstraint<RecorderTimeline> = {
  check: ({ items, reader }, timeline) =>
    items.filter(takesChannel).flatMap((item) => {
      const { start, end } = getItemExtent(timeline, item);
      const isDown = reader.getTrackItems(item.trackId).some((other) => {
        const down = getItemExtent(timeline, other);

        return other.type === "maintenance" && down.start < end && start < down.end;
      });

      return isDown
        ? [
            {
              code: "UNDER_MAINTENANCE",
              message: "The recorder is under maintenance then.",
              severity: "error",
              item: item.id,
            },
          ]
        : [];
    }),
};

/**
 * @param track - A recorder.
 * @returns How many things it records at once.
 */
const getCapacity = ({ data }: TimelineTrack): number =>
  typeof data === "object" && data !== null && "channels" in data ? Number(data.channels) : 1;

/** Recorders, and what they hold. */
export const recordersFeature = defineTimelineFeature({
  name: "recorders",
  dependencies: [layoutFeature, editingFeature],
  trackTypes: {
    site: trackType<
      SiteData,
      LayoutTrackDefinition & SizingTrackDefinition & EditingTrackDefinition
    >({
      accepts: [],
      layout: { height: 30 },
      sizing: { resizable: false },
    }),
    recorder: trackType<
      RecorderData,
      LayoutTrackDefinition & SizingTrackDefinition & EditingTrackDefinition
    >({
      accepts: ["recording", "reservation", "maintenance"],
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
    // Recordings have no operations: they are only to be read.
    reservation: itemType<ReservationData, EditingItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.from, end: data.until }),
      operations: {
        move: (draft, { id, data }, { trackId, start }) => {
          draft.updateItem(id, {
            trackId,
            data: { ...data, from: start, until: start + data.until - data.from },
          });
        },
        resizeStart: (draft, item, time) => setTimes(draft, item, { from: time }),
        resizeEnd: (draft, item, time) => setTimes(draft, item, { until: time }),
        remove: (draft, { id }) => draft.removeItem(id),
      },
    }),
    maintenance: itemType<MaintenanceData, LayoutItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.from, end: data.until }),
      getLayout: () => ({ role: "background" }),
    }),
  },
  contributions: {
    constraints: {
      availability,
      channels: limitOverlaps({ includes: takesChannel, capacity: getCapacity }),
    },
  },
});
