import { Button } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { useStore } from "@ptl/store/react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { usePlayhead, useTimeline, useTimelineStore } from "@ptl/timeline-react";

import { timelinePlugin } from "@/platform/timeline-plugin";

const formatTime = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const millis = value % 1_000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
};

/** NLE-style transport and anchored zoom controls for the subtitle timeline. */
export const TimelineControls = () => {
  const timeline = useTimeline();
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const timelineState = useStore(timelineFeature.state);
  const zoom = useTimelineStore((current) => current.getZoomLevel());
  const visibleRange = useTimelineStore((current) => current.getVisibleRange());
  const [{ playing, position }] = usePlayhead();
  const zoomAtPlayhead = (nextZoom: number): void => {
    const bounds = timeline.getBounds();
    const viewportWidth = timeline.getViewport().select((state) => state.widthPx);
    const positionRatio = Math.max(
      0,
      Math.min(1, (position - bounds.start) / Math.max(1, visibleRange)),
    );
    timeline.setZoom(Math.max(0, Math.min(1, nextZoom)), positionRatio * viewportWidth);
  };

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-t bg-muted/20 px-2">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Previous edit point"
        onClick={() => void platform.actions.execute(timelineFeature.actions.jumpToPreviousEdit)}
      >
        <SkipBack />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Step one frame backward"
        onClick={() => void platform.actions.execute(timelineFeature.actions.stepFrameBackward)}
      >
        <ChevronLeft />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={playing ? "Pause timeline" : "Play timeline"}
        onClick={() => {
          void platform.actions.execute(subtitle.actions.togglePlayback);
        }}
      >
        {playing ? <Pause /> : <Play />}
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Step one frame forward"
        onClick={() => void platform.actions.execute(timelineFeature.actions.stepFrameForward)}
      >
        <ChevronRight />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Next edit point"
        onClick={() => void platform.actions.execute(timelineFeature.actions.jumpToNextEdit)}
      >
        <SkipForward />
      </Button>
      <span className="w-24 font-mono text-[10px] tabular-nums">{formatTime(position)}</span>
      <select
        aria-label="Playback speed"
        value={timelineState.playbackRate}
        className="h-6 rounded border bg-background px-1 font-mono text-[10px]"
        onChange={(event) =>
          void platform.actions.execute(timelineFeature.actions.setPlaybackRate, {
            rate: Number(event.currentTarget.value),
          })
        }
      >
        {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
          <option key={rate} value={rate}>
            {rate}×
          </option>
        ))}
      </select>
      <div className="ml-auto h-4 w-px bg-border" />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Zoom out timeline"
        onClick={() => zoomAtPlayhead(zoom - 0.1)}
      >
        <ZoomOut />
      </Button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={zoom}
        aria-label="Timeline zoom"
        className="h-1 w-28 cursor-ew-resize accent-primary"
        onChange={(event) => zoomAtPlayhead(Number(event.currentTarget.value))}
      />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Zoom in timeline"
        onClick={() => zoomAtPlayhead(zoom + 0.1)}
      >
        <ZoomIn />
      </Button>
      <span className="w-9 text-right font-mono text-[9px] text-muted-foreground">
        {Math.round(zoom * 100)}%
      </span>
    </div>
  );
};
