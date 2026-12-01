import { createContext, type ReactNode, useContext } from "react";

import type { TimelineItem, TimelineTrack } from "@timeline/core";
import type { ItemRendererProps, TrackRendererProps } from "@timeline/ui";

import type { RecorderData, RecordingData, ReservationData } from "./recorders.ts";

/** The reservations that cannot be held, by id. */
export const ConflictsContext = createContext<ReadonlySet<string>>(new Set());

/**
 * Draws a recording.
 *
 * @param props - The recording.
 * @returns The bar.
 */
export const RecordingBar = ({
  item: { data },
}: ItemRendererProps<TimelineItem<"recording", RecordingData>>): ReactNode => (
  <div className="tl-bar recording" data-live={data.stoppedAt === undefined ? "" : undefined}>
    <span className="tl-bar-label">
      {data.stoppedAt === undefined && "● "}
      {data.title}
    </span>
  </div>
);

/**
 * Draws a reservation.
 *
 * @param props - The reservation.
 * @returns The bar.
 */
export const ReservationBar = ({
  item: { id, data },
}: ItemRendererProps<TimelineItem<"reservation", ReservationData>>): ReactNode => {
  const conflicts = useContext(ConflictsContext).has(id);

  return (
    <div className="tl-bar reservation" data-conflict={conflicts ? "" : undefined}>
      <span className="tl-bar-label">
        {conflicts && "⚠ "}
        {data.title}
      </span>
    </div>
  );
};

/**
 * Draws a maintenance.
 *
 * @returns The band.
 */
export const MaintenanceBand = (): ReactNode => <div className="maintenance" title="Maintenance" />;

/**
 * Draws the header of a recorder.
 *
 * @param props - The recorder.
 * @returns The header.
 */
export const RecorderHeader = ({
  track: { data },
}: TrackRendererProps<TimelineTrack<"recorder", RecorderData>>): ReactNode => (
  <span className="recorder">
    <strong>{data.name}</strong>
    <small>{data.channels === 1 ? "1 channel" : `${data.channels} channels`}</small>
  </span>
);
