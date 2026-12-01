import { type ReactNode, useRef } from "react";

import type { TrackRow } from "@timeline/core";

import type { DrawnTimeline } from "./types.ts";

/**
 * Draws what resizes a track, at the bottom of its header. Keys do it from the view.
 *
 * @param props - The timeline, and the track.
 * @returns The handle.
 */
export const ResizeHandle = ({
  timeline,
  row,
}: {
  readonly timeline: DrawnTimeline;
  readonly row: TrackRow;
}): ReactNode => {
  // Where the pointer was, and the height asked for, when it was pressed.
  const start = useRef<{ readonly y: number; readonly height: number } | undefined>(undefined);
  const stop = (): void => {
    start.current = undefined;
  };

  return (
    <div
      className="tl-resize"
      aria-hidden
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={() => timeline.resizeTrack(row.track.id, undefined)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;

        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { y: event.clientY, height: row.baseHeight };
      }}
      onPointerMove={(event) => {
        if (start.current === undefined) return;

        const { y, height } = start.current;
        timeline.resizeTrack(row.track.id, Math.max(0, height + event.clientY - y));
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
    />
  );
};
