import { useEffect, useMemo } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitleEditorPlugin } from "@ptl/subtitle-editor-core";
import {
  PlayheadModule,
  RulerModule,
  Timeline as TimelineCore,
  ViewportDragModule,
  WaveformModule,
} from "@ptl/timeline-core";
import {
  Playhead,
  Ruler,
  Timeline,
  TimelineProvider,
  Track,
  ViewportItem,
  Waveform,
} from "@ptl/timeline-react";

import { TimelineControls } from "./timeline-controls";

const formatTime = (milliseconds: number): string =>
  `${Math.floor(Math.max(0, milliseconds) / 60_000)}:${String(
    Math.floor((Math.max(0, milliseconds) % 60_000) / 1_000),
  ).padStart(2, "0")}`;

/** Timeline-package integration with waveform and selectable subtitle tracks. */
export const SubtitleTimelinePanel = () => {
  const platform = usePlatform();
  const editor = platform.plugins.get(subtitleEditorPlugin);
  const state = useStore(editor.state);
  const cues = state.document?.cues ?? [];
  const duration = Math.max(state.media?.durationMs ?? 0, cues[cues.length - 1]?.endMs ?? 10_000);
  const timeline = useMemo(
    () =>
      new TimelineCore({
        minVisibleRange: 1_000,
        maxVisibleRange: Math.max(duration, 60_000),
        visibleRange: Math.min(Math.max(duration, 10_000), 60_000),
        headerOffsetPx: 90,
        modules: [
          new RulerModule(),
          new WaveformModule(),
          new PlayheadModule(),
          new ViewportDragModule(),
        ],
      }),
    [duration],
  );

  useEffect(() => {
    const waveform = WaveformModule.for(timeline);
    waveform.setPeaks(state.media?.waveformPeaks ?? new Float32Array(1_000), duration);
  }, [duration, state.media?.waveformPeaks, timeline]);

  return (
    <TimelineProvider timeline={timeline}>
      <Timeline.Root className="bg-background text-xs">
        <Timeline.Layers className="min-h-0">
          <Timeline.Viewport className="overflow-hidden">
            <div className="min-w-full">
              <Ruler.Root className="h-7 border-b bg-muted/20">
                <Ruler.Header className="border-r px-2 py-1 text-muted-foreground">
                  Time
                </Ruler.Header>
                <Ruler.Ticks>
                  {({ unit, left }) => (
                    <div
                      className="absolute top-0 h-full border-l px-1 pt-1 font-mono text-[9px] text-muted-foreground"
                      style={{ left }}
                    >
                      {formatTime(unit)}
                    </div>
                  )}
                </Ruler.Ticks>
              </Ruler.Root>
              <Waveform.Root className="h-16 border-b">
                <Waveform.Header className="border-r p-2 text-muted-foreground">
                  Waveform
                </Waveform.Header>
                <Waveform.Canvas height={64} color="rgb(14 165 233 / .65)" />
              </Waveform.Root>
              <Track.Root height={72} className="border-b">
                <Track.Header className="border-r p-2 text-muted-foreground">
                  Subtitles
                </Track.Header>
                <Track.Content>
                  {cues.map((cue) => (
                    <ViewportItem
                      key={cue.id}
                      start={cue.startMs}
                      end={cue.endMs}
                      className={
                        cue.id === state.selectedCueId
                          ? "top-2 h-14 overflow-hidden rounded border border-primary bg-primary/20 text-[10px]"
                          : "top-2 h-14 overflow-hidden rounded border bg-muted text-[10px]"
                      }
                    >
                      <button
                        type="button"
                        className="h-full w-full overflow-hidden px-2 py-1 text-left"
                        onClick={() => {
                          void platform.actions.execute(editor.actions.selectCue, {
                            cueId: cue.id,
                          });
                        }}
                      >
                        {cue.text}
                      </button>
                    </ViewportItem>
                  ))}
                </Track.Content>
              </Track.Root>
            </div>
          </Timeline.Viewport>
          <Timeline.Overlay className="overflow-hidden">
            <Playhead.Root>
              <Playhead.Bar className="bg-red-500" />
              <Playhead.Head className="-ml-1 h-2 w-2 rotate-45 bg-red-500" />
              <Playhead.Handle />
            </Playhead.Root>
          </Timeline.Overlay>
        </Timeline.Layers>
        <TimelineControls />
      </Timeline.Root>
    </TimelineProvider>
  );
};
