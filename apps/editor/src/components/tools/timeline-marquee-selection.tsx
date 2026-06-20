import { useRef, useState, type PointerEvent } from "react";
import { usePlatform } from "@ptl/platform-react";
import type { SubtitleCue, SubtitleCueId } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";

import { intersectsTimelineMarquee } from "./timeline-marquee-geometry";

interface MarqueeDrag {
  readonly pointerId: number;
  readonly startX: number;
  readonly additive: boolean;
  readonly initialSelection: readonly SubtitleCueId[];
  readonly initialFocus?: SubtitleCueId;
  moved: boolean;
}

interface MarqueeRectangle {
  readonly left: number;
  readonly width: number;
}

const pointerX = (event: PointerEvent<HTMLElement>): number => {
  const bounds = event.currentTarget.getBoundingClientRect();
  return Math.max(0, Math.min(bounds.width, event.clientX - bounds.left));
};

/** Desktop-style drag rectangle that selects intersecting cues in one timeline track. */
export const TimelineMarqueeSelection = ({ cues }: { readonly cues: readonly SubtitleCue[] }) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const drag = useRef<MarqueeDrag>();
  const [rectangle, setRectangle] = useState<MarqueeRectangle>();

  const updateSelection = (
    container: HTMLDivElement,
    startX: number,
    endX: number,
    current: MarqueeDrag,
  ): void => {
    const bounds = container.getBoundingClientRect();
    const selectionLeft = bounds.left + Math.min(startX, endX);
    const selectionRight = bounds.left + Math.max(startX, endX);
    const cuesById = new Map(cues.map((cue) => [cue.id, cue]));
    const intersecting = [...container.parentElement!.querySelectorAll("[data-timeline-cue-id]")]
      .filter((element) => {
        const cueBounds = element.getBoundingClientRect();
        return intersectsTimelineMarquee(cueBounds, selectionLeft, selectionRight);
      })
      .map((element) => element.getAttribute("data-timeline-cue-id"))
      .filter((id): id is string => id !== null && cuesById.has(id))
      .map((id) => cuesById.get(id)!.id);
    const selection = current.additive
      ? [...new Set([...current.initialSelection, ...intersecting])]
      : intersecting;
    subtitle.editor.setSelection(
      selection,
      intersecting.at(-1) ?? (current.additive ? current.initialFocus : undefined),
    );
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = pointerX(event);
    const uiState = subtitle.editor.uiState.get();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX,
      additive: event.metaKey || event.ctrlKey,
      initialSelection: uiState.selectedCueIds,
      initialFocus: uiState.focusedCueId,
      moved: false,
    };
    setRectangle({ left: startX, width: 0 });
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const endX = pointerX(event);
    current.moved ||= Math.abs(endX - current.startX) >= 3;
    setRectangle({
      left: Math.min(current.startX, endX),
      width: Math.abs(endX - current.startX),
    });
    if (current.moved) updateSelection(event.currentTarget, current.startX, endX, current);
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

  return (
    <div
      data-testid="timeline-marquee-selection"
      className="absolute inset-0 z-0 cursor-default"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishSelection}
      onPointerCancel={finishSelection}
    >
      {rectangle ? (
        <div
          data-testid="timeline-marquee-rectangle"
          className="pointer-events-none absolute inset-y-1 rounded-sm border border-primary bg-primary/15"
          style={{ left: rectangle.left, width: rectangle.width }}
        />
      ) : null}
    </div>
  );
};
