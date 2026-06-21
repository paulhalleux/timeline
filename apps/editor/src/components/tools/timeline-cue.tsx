import { useRef } from "react";
import type { PointerEvent } from "react";
import type { SubtitleCue } from "@subtitle/core";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { SnapTargetsModule } from "@ptl/timeline-core";
import { useTimeline, ViewportItem } from "@ptl/timeline-react";
import { cn } from "@ptl/ui";
import {
  millisecondsToSubtitleTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";

type DragMode = "move" | "start" | "end";

const formatDuration = (cue: SubtitleCue): string =>
  `${((subtitleTimeToMilliseconds(cue.timing.end) - subtitleTimeToMilliseconds(cue.timing.start)) / 1_000).toFixed(1)}s`;

const formatStart = (cue: SubtitleCue): string => {
  const milliseconds = subtitleTimeToMilliseconds(cue.timing.start);
  const minutes = Math.floor(milliseconds / 60_000);
  const seconds = Math.floor((milliseconds % 60_000) / 1_000);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
};

/** Selectable subtitle cue with move and edge-resize interactions. */
export const TimelineCue = ({
  cue,
  selected,
  snappingEnabled,
  gridSnappingEnabled,
  snapThresholdPx,
  gridSizeMs,
  onSnapChange,
}: {
  readonly cue: SubtitleCue;
  readonly selected: boolean;
  readonly snappingEnabled: boolean;
  readonly gridSnappingEnabled: boolean;
  readonly snapThresholdPx: number;
  readonly gridSizeMs: number;
  readonly onSnapChange: (position: number | undefined) => void;
}) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timeline = useTimeline();
  const drag = useRef<
    | {
        readonly mode: DragMode;
        readonly pointerX: number;
        readonly startMs: number;
        readonly endMs: number;
        readonly groupId: string;
      }
    | undefined
  >(undefined);

  const startDrag = (event: PointerEvent<HTMLElement>, mode: DragMode): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSnapChange(undefined);
    drag.current = {
      mode,
      pointerX: event.clientX,
      startMs: subtitleTimeToMilliseconds(cue.timing.start),
      endMs: subtitleTimeToMilliseconds(cue.timing.end),
      groupId: `timeline:${cue.id}:${event.pointerId}`,
    };
    void platform.actions.execute(subtitle.actions.selectCue, { cueId: cue.id });
  };

  const moveDrag = (event: PointerEvent<HTMLElement>): void => {
    const current = drag.current;
    if (!current || !event.currentTarget.hasPointerCapture(event.pointerId)) {
      return;
    }
    const deltaMs = Math.round(timeline.pxToUnit(event.clientX - current.pointerX));
    const snapDistance = Math.abs(timeline.pxToUnit(snapThresholdPx));
    const snapTargets = SnapTargetsModule.for(timeline);
    const ownTargetIds = [`${cue.id}.start`, `${cue.id}.end`];
    const snapTime = (time: number): { time: number; snapped?: number; guide?: number } => {
      const target = snapTargets.getClosestTargetWithin(
        time,
        snapDistance,
        undefined,
        ownTargetIds,
      );
      const gridTime = Math.round(time / gridSizeMs) * gridSizeMs;
      const gridDistance =
        gridSnappingEnabled && Math.abs(gridTime - time) <= snapDistance
          ? Math.abs(gridTime - time)
          : Infinity;
      const targetDistance = target ? Math.abs(target.time - time) : Infinity;
      if (gridDistance < targetDistance) return { time: gridTime, snapped: gridTime };
      return target ? { time: target.time, snapped: target.time, guide: target.time } : { time };
    };
    const minimumDuration = 100;
    let startMs = current.startMs;
    let endMs = current.endMs;
    let snappedPosition: number | undefined;
    if (current.mode === "move") {
      startMs = Math.max(0, current.startMs + deltaMs);
      endMs = startMs + (current.endMs - current.startMs);
      if (snappingEnabled && !event.altKey) {
        const snappedStart = snapTime(startMs);
        const snappedEnd = snapTime(endMs);
        const startDelta =
          snappedStart.snapped === undefined ? undefined : snappedStart.time - startMs;
        const endDelta = snappedEnd.snapped === undefined ? undefined : snappedEnd.time - endMs;
        const snapDelta =
          startDelta === undefined
            ? endDelta
            : endDelta === undefined || Math.abs(startDelta) <= Math.abs(endDelta)
              ? startDelta
              : endDelta;
        if (snapDelta !== undefined) {
          startMs = Math.max(0, startMs + snapDelta);
          endMs = startMs + (current.endMs - current.startMs);
          snappedPosition =
            startDelta !== undefined &&
            (endDelta === undefined || Math.abs(startDelta) <= Math.abs(endDelta))
              ? snappedStart.guide
              : snappedEnd.guide;
        }
      }
    } else if (current.mode === "start") {
      startMs = Math.max(0, Math.min(current.startMs + deltaMs, current.endMs - minimumDuration));
      if (snappingEnabled && !event.altKey) {
        const snapped = snapTime(startMs);
        if (snapped.snapped !== undefined) {
          startMs = Math.min(snapped.time, current.endMs - minimumDuration);
          snappedPosition = snapped.guide;
        }
      }
    } else {
      endMs = Math.max(current.startMs + minimumDuration, current.endMs + deltaMs);
      if (snappingEnabled && !event.altKey) {
        const snapped = snapTime(endMs);
        if (snapped.snapped !== undefined) {
          endMs = Math.max(snapped.time, current.startMs + minimumDuration);
          snappedPosition = snapped.guide;
        }
      }
    }
    onSnapChange(snappedPosition);
    void platform.actions.execute(subtitle.actions.updateCueTiming, {
      cueId: cue.id,
      timing: {
        start: millisecondsToSubtitleTime(startMs),
        end: millisecondsToSubtitleTime(endMs),
      },
      groupId: current.groupId,
    });
  };

  const endDrag = (event: PointerEvent<HTMLElement>): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    drag.current = undefined;
    onSnapChange(undefined);
  };

  return (
    <ViewportItem
      data-timeline-cue-id={cue.id}
      start={subtitleTimeToMilliseconds(cue.timing.start)}
      end={subtitleTimeToMilliseconds(cue.timing.end)}
      className={cn(
        "group top-0 z-10 h-full min-w-6 overflow-hidden rounded-sm border border-primary/40 bg-primary/15 text-[9px] shadow-sm",
        selected && "z-20 border-primary bg-primary/25 ring-1 ring-primary/50",
      )}
    >
      <button
        type="button"
        className="flex h-full w-full cursor-grab flex-col justify-between overflow-hidden px-2 py-1 text-left active:cursor-grabbing"
        onPointerDown={(event) => startDrag(event, "move")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="block w-full truncate text-[10px] font-medium leading-4 text-foreground">
          {subtitleCueText(cue) || "Empty cue"}
        </span>
        <span className="flex w-full justify-between font-mono text-[8px] text-muted-foreground">
          <span>{formatStart(cue)}</span>
          <span>{formatDuration(cue)}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Resize start of ${subtitleCueText(cue)}`}
        className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize border-l-2 border-transparent transition-colors hover:border-primary group-hover:bg-primary/10"
        onPointerDown={(event) => startDrag(event, "start")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      <button
        type="button"
        aria-label={`Resize end of ${subtitleCueText(cue)}`}
        className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize border-r-2 border-transparent transition-colors hover:border-primary group-hover:bg-primary/10"
        onPointerDown={(event) => startDrag(event, "end")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
    </ViewportItem>
  );
};
