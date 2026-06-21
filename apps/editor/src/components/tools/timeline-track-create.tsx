import { useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "@ptl/platform-react";
import { SnapTargetsModule } from "@ptl/timeline-core";
import { useTimeline } from "@ptl/timeline-react";

import { timelinePlugin } from "@/platform/timeline-plugin";
import {
  createTimelineRangePreview,
  exceedsTimelineCreateThreshold,
  projectTrackPointerToTime,
} from "./timeline-track-create-geometry";

interface CreateDrag {
  readonly pointerId: number;
  readonly start: number;
  readonly startClientX: number;
  moved: boolean;
}

interface CreatePreview {
  readonly left: number;
  readonly width: number;
}

/** Empty-track interaction that creates a snapped cue from a dragged time range. */
export const TimelineTrackCreate = ({
  snappingEnabled,
  gridSnappingEnabled,
  snapThresholdPx,
  gridSizeMs,
}: {
  readonly snappingEnabled: boolean;
  readonly gridSnappingEnabled: boolean;
  readonly snapThresholdPx: number;
  readonly gridSizeMs: number;
}) => {
  const platform = usePlatform();
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const timeline = useTimeline();
  const drag = useRef<CreateDrag | undefined>(undefined);
  const [preview, setPreview] = useState<CreatePreview>();

  const pointerTime = (event: PointerEvent<HTMLDivElement>): number => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = projectTrackPointerToTime(timeline, event.clientX, bounds.left);
    if (!snappingEnabled || event.altKey) return Math.max(0, position);
    const distance = Math.abs(timeline.pxToUnit(snapThresholdPx));
    const target = SnapTargetsModule.for(timeline).getClosestTargetWithin(position, distance);
    const grid = Math.round(position / gridSizeMs) * gridSizeMs;
    const gridDistance = gridSnappingEnabled ? Math.abs(grid - position) : Infinity;
    if (target && Math.abs(target.time - position) <= gridDistance) {
      return Math.max(0, target.time);
    }
    return Math.max(0, gridSnappingEnabled ? grid : position);
  };

  const updatePreview = (start: number, end: number): void => {
    setPreview(createTimelineRangePreview(timeline, start, end));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = pointerTime(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      start,
      startClientX: event.clientX,
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const end = pointerTime(event);
    current.moved ||= exceedsTimelineCreateThreshold(current.startClientX, event.clientX);
    if (current.moved) updatePreview(current.start, end);
  };

  const finishCreate = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const end = pointerTime(event);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (current.moved) {
      void platform.actions.execute(timelineFeature.actions.createCue, {
        start: current.start,
        end,
      });
    }
    drag.current = undefined;
    setPreview(undefined);
  };
  const cancelCreate = (): void => {
    drag.current = undefined;
    setPreview(undefined);
  };

  return (
    <div
      data-testid="timeline-track-create"
      className="absolute inset-0 z-0 cursor-crosshair"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishCreate}
      onPointerCancel={cancelCreate}
      onLostPointerCapture={cancelCreate}
    >
      {preview ? (
        <div
          data-testid="timeline-create-preview"
          className="pointer-events-none absolute inset-y-1 rounded-sm border border-dashed border-primary bg-primary/10"
          style={preview}
        />
      ) : null}
    </div>
  );
};
