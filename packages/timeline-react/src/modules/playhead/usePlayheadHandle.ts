import React from "react";

import { useTimeline } from "../../timeline";
import { shouldApplyHorizontalMouseEvent } from "../../utils/mouse-event.ts";
import { usePlayheadApi } from "./usePlayhead.ts";

/**
 * Creates pointer handlers for the draggable playhead.
 * @param snap - Optional position resolver applied while dragging.
 * @param onPositionChange - Optional callback invoked after an interactive move.
 */
export const usePlayheadHandle = (
  snap?: (position: number) => number,
  onPositionChange?: (position: number) => void,
) => {
  const timeline = useTimeline();
  const playheadApi = usePlayheadApi();
  return {
    onPointerDown: React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    }, []),
    onPointerMove: React.useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        if (!shouldApplyHorizontalMouseEvent(e)) return;

        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          const delta = timeline.pxToUnit(e.movementX);
          const next = Math.max(0, playheadApi.getPosition() + delta);
          const position = snap ? snap(next) : next;
          playheadApi.setPosition(position);
          onPositionChange?.(position);
        }
      },
      [onPositionChange, playheadApi, snap, timeline],
    ),
    onPointerUp: React.useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }, []),
  };
};
