import React from "react";

import { useTimeline } from "../../timeline";
import { shouldApplyHorizontalMouseEvent } from "../../utils/mouse-event.ts";
import { usePlayheadApi } from "./usePlayhead.ts";

export interface PlayheadHandleOptions {
  readonly transformPosition?: (position: number) => number;
  readonly onPositionChange?: (position: number) => void;
  readonly onDragEnd?: () => void;
}

/** Creates pointer handlers for a draggable, optionally snapping playhead. */
export const usePlayheadHandle = (options: PlayheadHandleOptions = {}) => {
  const timeline = useTimeline();
  const playheadApi = usePlayheadApi();
  return {
    onPointerDown: React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
    }, []),
    onPointerMove: React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!shouldApplyHorizontalMouseEvent(e)) return;

        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          const delta = timeline.pxToUnit(e.movementX);
          const next = options.transformPosition
            ? options.transformPosition(playheadApi.getPosition() + delta)
            : playheadApi.getPosition() + delta;
          playheadApi.setPosition(next);
          options.onPositionChange?.(next);
        }
      },
      [options, playheadApi, timeline],
    ),
    onPointerUp: React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.releasePointerCapture(e.pointerId);
        options.onDragEnd?.();
      },
      [options],
    ),
  };
};
