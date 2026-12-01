import { useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "@ptl/platform-react";
import type { SubtitleCue, SubtitleCueId } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";
import { useTimelineStore } from "@ptl/timeline-react";

import {
  intersectsTimelineMarquee,
  type TimelineSelectionBounds,
} from "./timeline-marquee-geometry";

interface MarqueeDrag {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly additive: boolean;
  readonly initialSelection: readonly SubtitleCueId[];
  readonly initialFocus?: SubtitleCueId;
  moved: boolean;
}

interface MarqueeRectangle {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const selectionBounds = (
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): TimelineSelectionBounds => ({
  left: Math.min(startX, endX),
  right: Math.max(startX, endX),
  top: Math.min(startY, endY),
  bottom: Math.max(startY, endY),
});

/** Free-form desktop selection initiated from the waveform canvas. */
export const TimelineMarqueeSelection = ({ cues }: { readonly cues: readonly SubtitleCue[] }) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const headerOffset = useTimelineStore((timeline) => timeline.getViewport().getHeaderOffsetPx());
  const drag = useRef<MarqueeDrag | undefined>(undefined);
  const [rectangle, setRectangle] = useState<MarqueeRectangle>();

  const updateSelection = (selection: TimelineSelectionBounds, current: MarqueeDrag): void => {
    const cuesById = new Map(cues.map((cue) => [cue.id, cue]));
    const intersecting = [...document.querySelectorAll("[data-timeline-cue-id]")]
      .filter((element) => intersectsTimelineMarquee(element.getBoundingClientRect(), selection))
      .map((element) => element.getAttribute("data-timeline-cue-id"))
      .filter((id): id is string => id !== null && cuesById.has(id))
      .map((id) => cuesById.get(id)!.id);
    const next = current.additive
      ? [...new Set([...current.initialSelection, ...intersecting])]
      : intersecting;
    subtitle.editor.setSelection(
      next,
      intersecting.at(-1) ?? (current.additive ? current.initialFocus : undefined),
    );
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const uiState = subtitle.editor.uiState.get();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      additive: event.metaKey || event.ctrlKey,
      initialSelection: uiState.selectedCueIds,
      initialFocus: uiState.focusedCueId,
      moved: false,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const bounds = selectionBounds(current.startX, current.startY, event.clientX, event.clientY);
    current.moved ||= bounds.right - bounds.left >= 3 || bounds.bottom - bounds.top >= 3;
    if (!current.moved) return;
    setRectangle({
      left: bounds.left,
      top: bounds.top,
      width: bounds.right - bounds.left,
      height: bounds.bottom - bounds.top,
    });
    updateSelection(bounds, current);
  };

  const finishSelection = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!current.moved && !current.additive) subtitle.editor.setSelection([]);
    drag.current = undefined;
    setRectangle(undefined);
  };
  const cancelSelection = (): void => {
    drag.current = undefined;
    setRectangle(undefined);
  };

  return (
    <>
      <div
        data-testid="timeline-marquee-selection"
        className="absolute inset-y-0 z-20 cursor-crosshair"
        style={{ left: headerOffset, right: 0 }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSelection}
        onPointerCancel={cancelSelection}
        onLostPointerCapture={cancelSelection}
      />
      {rectangle ? (
        <div
          data-testid="timeline-marquee-rectangle"
          className="pointer-events-none fixed z-50 rounded-sm border border-primary bg-primary/15"
          style={rectangle}
        />
      ) : null}
    </>
  );
};
