import React from "react";

import { useTimeline } from "../../timeline";
import { shouldApplyHorizontalMouseEvent } from "../../utils/mouse-event.ts";
import { usePlayheadApi } from "./usePlayhead.ts";

/**
 * Creates pointer handlers for the draggable playhead.
 * @param snap - Optional position resolver applied while dragging.
 */
export const usePlayheadHandle = (snap?: (position: number) => number) => {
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
          const next = Math.max(0, playheadApi.getPosition() + delta);
          playheadApi.setPosition(snap ? snap(next) : next);
        }
      },
      [playheadApi, snap, timeline],
    ),
    onPointerUp: React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }, []),
  };
};
