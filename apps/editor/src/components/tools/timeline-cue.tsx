import { useRef } from "react";
import type { PointerEvent } from "react";
import type { SubtitleCue } from "@subtitle/core";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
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
}: {
  readonly cue: SubtitleCue;
  readonly selected: boolean;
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
      }
    | undefined
  >(undefined);

  const startDrag = (event: PointerEvent<HTMLElement>, mode: DragMode): void => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      mode,
      pointerX: event.clientX,
      startMs: subtitleTimeToMilliseconds(cue.timing.start),
      endMs: subtitleTimeToMilliseconds(cue.timing.end),
    };
    void platform.actions.execute(subtitle.actions.selectCue, { cueId: cue.id });
  };

  const moveDrag = (event: PointerEvent<HTMLElement>): void => {
    const current = drag.current;
    if (!current || !event.currentTarget.hasPointerCapture(event.pointerId)) {
      return;
    }
    const deltaMs = Math.round(timeline.pxToUnit(event.clientX - current.pointerX));
    const minimumDuration = 100;
    let startMs = current.startMs;
    let endMs = current.endMs;
    if (current.mode === "move") {
      startMs = Math.max(0, current.startMs + deltaMs);
      endMs = startMs + (current.endMs - current.startMs);
    } else if (current.mode === "start") {
      startMs = Math.max(0, Math.min(current.startMs + deltaMs, current.endMs - minimumDuration));
    } else {
      endMs = Math.max(current.startMs + minimumDuration, current.endMs + deltaMs);
    }
    void platform.actions.execute(subtitle.actions.updateCueTiming, {
      cueId: cue.id,
      timing: {
        start: millisecondsToSubtitleTime(startMs),
        end: millisecondsToSubtitleTime(endMs),
      },
    });
  };

  const endDrag = (event: PointerEvent<HTMLElement>): void => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    drag.current = undefined;
  };

  return (
    <ViewportItem
      start={subtitleTimeToMilliseconds(cue.timing.start)}
      end={subtitleTimeToMilliseconds(cue.timing.end)}
      className={cn(
        "group top-1.5 h-[46px] min-w-6 overflow-hidden rounded-[3px] border border-violet-400/45 bg-violet-500/20 text-[9px] shadow-sm",
        selected && "border-violet-300 bg-violet-500/35 ring-1 ring-violet-300/70",
      )}
    >
      <button
        type="button"
        className="flex h-full w-full cursor-grab flex-col justify-between overflow-hidden px-2 py-1 text-left active:cursor-grabbing"
        onPointerDown={(event) => startDrag(event, "move")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
      >
        <span className="block w-full truncate text-[10px] font-medium leading-4 text-violet-50">
          {subtitleCueText(cue) || "Empty cue"}
        </span>
        <span className="flex w-full justify-between font-mono text-[8px] text-violet-200/65">
          <span>{formatStart(cue)}</span>
          <span>{formatDuration(cue)}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Resize start of ${subtitleCueText(cue)}`}
        className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize border-l-2 border-transparent bg-violet-200/0 transition-colors hover:border-violet-100 hover:bg-violet-200/25 group-hover:bg-violet-200/10"
        onPointerDown={(event) => startDrag(event, "start")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
      />
      <button
        type="button"
        aria-label={`Resize end of ${subtitleCueText(cue)}`}
        className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize border-r-2 border-transparent bg-violet-200/0 transition-colors hover:border-violet-100 hover:bg-violet-200/25 group-hover:bg-violet-200/10"
        onPointerDown={(event) => startDrag(event, "end")}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
      />
    </ViewportItem>
  );
};
