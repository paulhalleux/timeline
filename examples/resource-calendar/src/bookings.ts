import {
  addWallTime,
  type ClipboardItemDefinition,
  clipboardFeature,
  type ContentOptions,
  contentFeature,
  defineModel,
  defineTimelineFeature,
  type Diagnostic,
  type EditConstraint,
  editingFeature,
  type EditingItemDefinition,
  type EditingTrackDefinition,
  fromWallTime,
  getCalendarDays,
  isSameRange,
  type ItemSource,
  itemType,
  layoutFeature,
  type LayoutItemDefinition,
  refuse,
  type TimelineCore,
  type TimelineDraft,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
  toWallTime,
  trackType,
  viewportFeature,
  type ViewportState,
} from "@timeline/core";

/** Payload of a room. */
export interface RoomData {
  readonly name: string;
  readonly seats: number;
  readonly building: string;
  /** Time zone of the building: when it opens, and what its bookings repeat in. */
  readonly timeZone: string;
  /** Hours it opens and closes at, on weekdays. */
  readonly opens: number;
  readonly closes: number;
}

/** Payload of a booking. */
export interface BookingData {
  readonly title: string;
  readonly from: number;
  readonly until: number;
  /** How it repeats: a rule, whose occurrences are computed where they are shown. */
  readonly repeats?: { readonly days: number; readonly until: number } | undefined;
}

/** Payload of an occurrence of a booking that repeats. */
export interface OccurrenceData {
  readonly title: string;
  readonly from: number;
  readonly until: number;
  readonly bookingId: string;
}

/** Codes of the edits of bookings refused. */
export const BOOKING_CODES = {
  /** A booking would be too short. */
  TOO_SHORT: "TOO_SHORT",
  /** A room would be booked while it is closed. */
  CLOSED: "CLOSED",
} as const;

type Room = TimelineTrack<"room", RoomData>;
type Booking = TimelineItem<string, BookingData>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Shortest booking. */
const SHORTEST = 15 * MINUTE;

/**
 * @param track - A track.
 * @returns Whether it is a room.
 */
const isRoom = (track: TimelineTrack): track is Room => track.type === "room";

/**
 * @param item - An item.
 * @returns Whether it is a booking.
 */
const isBooking = (item: TimelineItem): item is TimelineItem<"booking", BookingData> =>
  item.type === "booking";

/**
 * Finds when a room is closed.
 *
 * @param room - The room.
 * @param range - A range.
 * @returns The times it is, on the days that share some of the range.
 */
export const getClosedTimes = (
  { timeZone, opens, closes }: RoomData,
  range: TimeRange,
): readonly TimeRange[] => {
  const closed: TimeRange[] = [];
  const add = (start: number, end: number): void => {
    const last = closed.at(-1);
    if (last?.end === start) closed[closed.length - 1] = { start: last.start, end };
    else closed.push({ start, end });
  };

  for (const { start, end, weekday } of getCalendarDays(range, timeZone)) {
    const midnight = Math.floor(toWallTime(start, timeZone) / DAY) * DAY;

    if (weekday > 5) add(start, end);
    else {
      add(start, fromWallTime(midnight + opens * HOUR, timeZone));
      add(fromWallTime(midnight + closes * HOUR, timeZone), end);
    }
  }

  return closed;
};

/**
 * @param room - A room.
 * @param range - A range.
 * @returns Whether it is closed for some of it.
 */
const isClosed = (room: RoomData, range: TimeRange): boolean =>
  getClosedTimes(room, range).some(({ start, end }) => start < range.end && range.start < end);

/**
 * Finds the occurrences of a booking, at the same time of the day whatever its clocks did since.
 *
 * @param booking - The booking.
 * @param timeZone - Time zone of its room.
 * @param range - A range.
 * @returns Those in the range, without the first one, which is the booking itself.
 */
export const getOccurrences = (
  { id, trackId, data }: Booking,
  timeZone: string,
  range: TimeRange,
): readonly TimelineItem<"occurrence", OccurrenceData>[] => {
  const { title, from, until, repeats } = data;
  if (repeats === undefined) return [];

  const occurrences: TimelineItem<"occurrence", OccurrenceData>[] = [];
  const duration = until - from;
  const step = repeats.days * DAY;
  const last = Math.min(range.end, repeats.until);
  // A day less, for what clocks change.
  const first = Math.max(1, Math.floor((range.start - duration - DAY - from) / step));

  for (let index = first; ; index += 1) {
    const start = addWallTime(from, index * step, timeZone);
    if (start >= last) return occurrences;

    if (start + duration > range.start) {
      occurrences.push({
        id: `${id}:${index}`,
        type: "occurrence",
        trackId,
        data: { title, from: start, until: start + duration, bookingId: id },
      });
    }
  }
};

/** What is computed, is computed from. */
type CalendarTimeline = TimelineCore<TimelineTrack, TimelineItem, ViewportState, ContentOptions>;

/** Reads the days shown: the same ones while they are panned within. */
const getDays = defineModel(
  (timeline: CalendarTimeline): TimeRange => {
    const { start, end } = timeline.getFeatureState("range");

    return { start: Math.floor(start / DAY) * DAY, end: Math.ceil(end / DAY) * DAY };
  },
  { isEqual: isSameRange },
);

/** When rooms are closed, for the days shown. */
const closedSource: ItemSource<CalendarTimeline> = {
  getItems: (timeline) => {
    const days = getDays(timeline);

    return timeline
      .getTracks()
      .filter(isRoom)
      .flatMap((room) =>
        getClosedTimes(room.data, days).map((data) => ({
          id: `closed:${room.id}:${data.start}`,
          type: "closed",
          trackId: room.id,
          data,
        })),
      );
  },
};

/** Occurrences of what repeats, for the days shown: never an endless one. */
const occurrenceSource: ItemSource<CalendarTimeline> = {
  getItems: (timeline) => {
    const days = getDays(timeline);
    const rooms = new Map(
      timeline
        .getTracks()
        .filter(isRoom)
        .map((room) => [room.id, room]),
    );

    return timeline
      .getItems()
      .filter(isBooking)
      .flatMap((booking) => {
        const room = rooms.get(booking.trackId);

        if (room === undefined) return [];

        // What repeats each day does not on those the room is closed.
        return getOccurrences(booking, room.data.timeZone, days).filter(
          ({ data: { from, until } }) => !isClosed(room.data, { start: from, end: until }),
        );
      });
  },
};

/** Rooms are booked while they are open. */
const openHours: EditConstraint = {
  check: ({ items, reader }) =>
    items.filter(isBooking).flatMap((booking): readonly Diagnostic[] => {
      const { from, until } = booking.data;
      const room = reader.getTrack(booking.trackId);
      if (room === undefined || !isRoom(room)) return [];

      return isClosed(room.data, { start: from, end: until })
        ? [
            {
              code: BOOKING_CODES.CLOSED,
              message: `${room.data.name} is closed then.`,
              severity: "error",
              item: booking.id,
            },
          ]
        : [];
    }),
};

/**
 * Changes when a booking is.
 *
 * @param draft - The records.
 * @param item - The booking.
 * @param times - When it is.
 * @throws TimelineMutationError when it would be too short.
 */
const setTimes = (
  draft: TimelineDraft,
  { id, data }: Booking,
  times: Partial<Pick<BookingData, "from" | "until">>,
): void => {
  const next = { ...data, ...times };
  if (next.until - next.from < SHORTEST) {
    refuse({
      code: BOOKING_CODES.TOO_SHORT,
      message: "A booking lasts a quarter of an hour at least.",
      severity: "error",
      item: id,
    });
  }

  draft.updateItem(id, { data: next });
};

/**
 * @param data - What is booked, or closed.
 * @returns When it is.
 */
const getSpan = (data: { readonly from: number; readonly until: number }) =>
  ({ kind: "interval", start: data.from, end: data.until }) as const;

/** Rooms, their bookings, and what is computed of both. */
export const bookingsFeature = defineTimelineFeature({
  name: "bookings",
  dependencies: [contentFeature, viewportFeature, layoutFeature, editingFeature, clipboardFeature],
  trackTypes: {
    room: trackType<RoomData, EditingTrackDefinition>({ accepts: ["booking"] }),
  },
  itemTypes: {
    booking: itemType<BookingData, EditingItemDefinition & ClipboardItemDefinition>({
      getExtent: ({ data }) => getSpan(data),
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
      // A copy is booked once, whatever it is a copy of.
      copyItem: (draft, item, { id, trackId, start }) => {
        const { title, from, until } = item.data;

        draft.addItem({
          ...item,
          id,
          trackId,
          data: { title, from: start, until: start + until - from },
        });
      },
    }),
    // Occurrences have no operations: it is the booking that is edited.
    occurrence: itemType<OccurrenceData>({ getExtent: ({ data }) => getSpan(data) }),
    closed: itemType<TimeRange, LayoutItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", ...data }),
      getLayout: () => ({ role: "background" }),
    }),
  },
  contributions: {
    itemSources: { closed: closedSource, occurrences: occurrenceSource },
    constraints: { openHours },
  },
});
