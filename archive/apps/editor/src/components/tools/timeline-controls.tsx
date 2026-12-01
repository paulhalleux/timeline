import { Button } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { useStore } from "@ptl/store/react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { usePlayhead, useTimeline, useTimelineStore } from "@ptl/timeline-react";

import { timelinePlugin } from "@/platform/timeline-plugin";
import { TimelinePlaybackSpeedMenu } from "./timeline-playback-speed-menu";
import { TimelineTransportButtons } from "./timeline-transport-buttons";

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
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const fallbackFrameRate = useStore(platform.settings.select(timelineFeature.settings.frameRate));
  const frameRate = media?.frameRate ?? fallbackFrameRate;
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
    <div className="flex h-10 shrink-0 items-center gap-2 overflow-hidden border-t bg-muted/20 px-2">
      <TimelineTransportButtons
        playing={playing}
        canTrim={uiState.focusedCueId !== undefined}
        onPreviousEdit={() =>
          void platform.actions.execute(timelineFeature.actions.jumpToPreviousEdit)
        }
        onStepBackward={() =>
          void platform.actions.execute(timelineFeature.actions.stepFrameBackward)
        }
        onPlayingChange={() => void platform.actions.execute(subtitle.actions.togglePlayback)}
        onStepForward={() =>
          void platform.actions.execute(timelineFeature.actions.stepFrameForward)
        }
        onNextEdit={() => void platform.actions.execute(timelineFeature.actions.jumpToNextEdit)}
        onTrimStart={() =>
          void platform.actions.execute(timelineFeature.actions.trimCueStartToPlayhead)
        }
        onTrimEnd={() =>
          void platform.actions.execute(timelineFeature.actions.trimCueEndToPlayhead)
        }
      />
      <span className="w-24 shrink-0 font-mono text-[10px] tabular-nums">
        {formatTime(position)}
      </span>
      <TimelinePlaybackSpeedMenu
        rate={timelineState.playbackRate}
        onRateChange={(rate) =>
          void platform.actions.execute(timelineFeature.actions.setPlaybackRate, { rate })
        }
      />
      <span
        className="hidden shrink-0 rounded border bg-background/60 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground sm:inline"
        title={media?.frameRate ? "Detected from imported video" : "Configured fallback frame rate"}
      >
        {Number(frameRate.toFixed(3))} fps
      </span>
      <div className="ml-auto hidden h-4 w-px shrink-0 bg-border md:block" />
      <Button
        variant="ghost"
        size="icon-xs"
        className="hidden md:inline-flex"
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
        className="hidden h-1 w-20 cursor-ew-resize accent-primary md:block"
        onChange={(event) => zoomAtPlayhead(Number(event.currentTarget.value))}
      />
      <Button
        variant="ghost"
        size="icon-xs"
        className="hidden md:inline-flex"
        aria-label="Zoom in timeline"
        onClick={() => zoomAtPlayhead(zoom + 0.1)}
      >
        <ZoomIn />
      </Button>
      <span className="hidden w-9 text-right font-mono text-[9px] text-muted-foreground lg:inline">
        {Math.round(zoom * 100)}%
      </span>
    </div>
  );
};
