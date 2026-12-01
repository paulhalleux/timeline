import type { ReactNode } from "react";

import type { GroupData, TimelineItem, TimelineTrack } from "@timeline/core";
import type { ItemRendererProps, TrackRendererProps } from "@timeline/ui";

import type { BookingData, OccurrenceData, RoomData } from "./bookings.ts";

/**
 * Draws a booking.
 *
 * @param props - The booking.
 * @returns The bar.
 */
export const BookingBar = ({
  item: { data },
}: ItemRendererProps<TimelineItem<"booking", BookingData>>): ReactNode => (
  <div className="tl-bar booking">
    <span className="tl-bar-label">
      {data.repeats !== undefined && "↻ "}
      {data.title}
    </span>
  </div>
);

/**
 * Draws an occurrence of a booking.
 *
 * @param props - The occurrence.
 * @returns The bar.
 */
export const OccurrenceBar = ({
  item: { data },
}: ItemRendererProps<TimelineItem<"occurrence", OccurrenceData>>): ReactNode => (
  <div className="tl-bar occurrence">
    <span className="tl-bar-label">↻ {data.title}</span>
  </div>
);

/**
 * Draws when a room is closed.
 *
 * @returns The band.
 */
export const ClosedBand = (): ReactNode => <div className="closed" title="Closed" />;

/**
 * Draws the header of a room.
 *
 * @param props - The room.
 * @returns The header.
 */
export const RoomHeader = ({
  track: { data },
}: TrackRendererProps<TimelineTrack<"room", RoomData>>): ReactNode => (
  <span className="room">
    <strong>{data.name}</strong>
    <small>
      {data.seats} seats · {data.building}
    </small>
  </span>
);

/**
 * Draws the header of a group of rooms.
 *
 * @param props - The group.
 * @returns The header.
 */
export const GroupHeader = ({
  track: { data },
}: TrackRendererProps<TimelineTrack<"group", GroupData>>): ReactNode => (
  <span>
    <strong>{data.label}</strong> · {data.count}
  </span>
);
