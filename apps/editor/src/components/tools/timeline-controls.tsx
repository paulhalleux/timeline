import { Button } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { Maximize2, Pause, Play, ZoomIn, ZoomOut } from "lucide-react";
import { usePlayhead, useTimeline, useTimelineStore } from "@ptl/timeline-react";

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
    <div className="flex h-9 shrink-0 items-center gap-1 border-t border-zinc-700/80 bg-[#181b21] px-2 text-zinc-300">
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
      <span className="w-24 font-mono text-[10px] tabular-nums text-zinc-300">
        {formatTime(position)}
      </span>
      <div className="mx-1 h-4 w-px bg-zinc-700" />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Fit timeline"
        onClick={() => {
          timeline.setCurrentPosition(0);
          timeline.setZoom(0);
        }}
      >
        <Maximize2 />
      </Button>
      <span className="text-[9px] text-zinc-500">Fit</span>
      <div className="ml-auto h-4 w-px bg-zinc-700" />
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
        className="h-1 w-28 cursor-ew-resize accent-violet-400"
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
      <span className="w-9 text-right font-mono text-[9px] text-zinc-500">
        {Math.round(zoom * 100)}%
      </span>
    </div>
  );
};
