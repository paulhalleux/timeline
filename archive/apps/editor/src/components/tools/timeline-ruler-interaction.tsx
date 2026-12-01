import { useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { useTimeline } from "@ptl/timeline-react";

import { timelinePlugin } from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime } from "@/platform/subtitle-time";

interface RulerDrag {
  readonly pointerId: number;
  readonly start: number;
  moved: boolean;
}

interface RegionPreview {
  readonly left: number;
  readonly width: number;
}

/** Click-to-seek and drag-to-define-loop interaction for the timeline ruler. */
export const TimelineRulerInteraction = ({
  snap,
}: {
  readonly snap?: (position: number) => number;
}) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const timeline = useTimeline();
  const drag = useRef<RulerDrag | undefined>(undefined);
  const [preview, setPreview] = useState<RegionPreview>();

  const pointerTime = (event: PointerEvent<HTMLDivElement>): number => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = Math.max(
      0,
      timeline.getBounds().start + timeline.pxToUnit(event.clientX - bounds.left),
    );
    return snap ? snap(position) : position;
  };

  const updatePreview = (start: number, end: number): void => {
    const bounds = timeline.getBounds();
    setPreview({
      left: timeline.unitToPx(Math.min(start, end) - bounds.start),
      width: Math.max(1, timeline.unitToPx(Math.abs(end - start))),
    });
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = pointerTime(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, start, moved: false };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const end = pointerTime(event);
    current.moved ||= Math.abs(timeline.unitToPx(end - current.start)) >= 3;
    if (current.moved) updatePreview(current.start, end);
  };

  const finishInteraction = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const end = pointerTime(event);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (current.moved) {
      void platform.actions.execute(timelineFeature.actions.setLoopRegion, {
        start: current.start,
        end,
      });
    } else {
      timelineFeature.notifySeek();
      void platform.actions.execute(subtitle.actions.setPlayhead, {
        position: millisecondsToSubtitleTime(end),
      });
    }
    drag.current = undefined;
    setPreview(undefined);
  };
  const cancelInteraction = (): void => {
    drag.current = undefined;
    setPreview(undefined);
  };

  return (
    <div
      data-testid="timeline-ruler-interaction"
      className="absolute inset-0 z-10 cursor-pointer"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishInteraction}
      onPointerCancel={cancelInteraction}
      onLostPointerCapture={cancelInteraction}
    >
      {preview ? (
        <div
          className="pointer-events-none absolute inset-y-0 border-x border-primary bg-primary/15"
          style={preview}
        />
      ) : null}
    </div>
  );
};
