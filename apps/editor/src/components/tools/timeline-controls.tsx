import { Button } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { Magnet, Maximize2, Pause, Play, ZoomIn, ZoomOut } from "lucide-react";
import { usePlayhead, useTimeline, useTimelineStore } from "@ptl/timeline-react";

const formatTime = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const millis = value % 1_000;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
};

/** NLE-style transport and anchored zoom controls for the subtitle timeline. */
export const TimelineControls = ({
  duration,
  snappingEnabled,
  onSnappingEnabledChange,
}: {
  readonly duration: number;
  readonly snappingEnabled: boolean;
  readonly onSnappingEnabledChange: (enabled: boolean) => void;
}) => {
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
    <div className="flex h-9 shrink-0 items-center gap-1 border-t bg-muted/20 px-2">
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
      <span className="w-24 font-mono text-[10px] tabular-nums">{formatTime(position)}</span>
      <div className="mx-1 h-4 w-px bg-border" />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Fit timeline"
        onClick={() => timeline.fitRange(0, duration)}
      >
        <Maximize2 />
      </Button>
      <span className="text-[9px] text-muted-foreground">Fit</span>
      <Button
        variant={snappingEnabled ? "secondary" : "ghost"}
        size="icon-xs"
        aria-label="Toggle timeline snapping"
        aria-pressed={snappingEnabled}
        onClick={() => onSnappingEnabledChange(!snappingEnabled)}
      >
        <Magnet />
      </Button>
      <span className="hidden text-[9px] text-muted-foreground sm:inline">Snap</span>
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
