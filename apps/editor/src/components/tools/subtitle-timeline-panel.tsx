import { useEffect, useMemo } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import {
  PlayheadModule,
  RulerModule,
  Timeline as TimelineCore,
  ViewportDragModule,
  WaveformModule,
} from "@ptl/timeline-core";
import { Playhead, Ruler, Timeline, TimelineProvider, Track, Waveform } from "@ptl/timeline-react";

import { TimelineControls } from "./timeline-controls";
import { TimelineCue } from "./timeline-cue";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

const formatTime = (milliseconds: number): string =>
  `${Math.floor(Math.max(0, milliseconds) / 60_000)}:${String(
    Math.floor((Math.max(0, milliseconds) % 60_000) / 1_000),
  ).padStart(2, "0")}`;

/** Timeline-package integration with waveform and selectable subtitle tracks. */
export const SubtitleTimelinePanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const track =
    documentState.document?.tracks.find((candidate) => candidate.id === uiState.activeTrackId) ??
    documentState.document?.tracks[0];
  const cues = track?.cues ?? [];
  const duration = Math.max(
    media?.durationMs ?? 0,
    subtitleTimeToMilliseconds(
      cues[cues.length - 1]?.timing.end ?? millisecondsToSubtitleTime(10_000),
    ),
  );
  const timeline = useMemo(
    () =>
      new TimelineCore({
        minVisibleRange: 1_000,
        maxVisibleRange: 1_000 * 60 * 2,
        visibleRange: 10_000,
        headerOffsetPx: 76,
        modules: [
          new RulerModule(),
          new WaveformModule(),
          new PlayheadModule(),
          new ViewportDragModule(),
        ],
      }),
    [],
  );

  useEffect(() => {
    const waveform = WaveformModule.for(timeline);
    waveform.setPeaks(media?.waveformPeaks ?? new Float32Array(), duration);
  }, [duration, media?.waveformPeaks, timeline]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    if (uiState.playing) playhead.play(1);
    else playhead.pause();
  }, [uiState.playing, timeline]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    const subscription = playhead.getStore().subscribeNotify(() => {
      void platform.actions.execute(subtitle.actions.setPlayhead, {
        position: millisecondsToSubtitleTime(playhead.getPosition()),
      });
    });
    return () => subscription.dispose();
  }, [platform.actions, subtitle.actions.setPlayhead, timeline]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    const position = subtitleTimeToMilliseconds(uiState.playhead);
    if (Math.round(playhead.getPosition()) !== Math.round(position)) {
      playhead.setPosition(position);
    }
  }, [timeline, uiState.playhead]);

  return (
    <TimelineProvider timeline={timeline}>
      <Timeline.Root className="bg-background text-xs">
        <Timeline.Layers className="min-h-0">
          <Timeline.Viewport className="overflow-hidden bg-muted/5">
            <div className="min-w-full select-none">
              <Ruler.Root className="h-6 border-b bg-muted/30">
                <Ruler.Header className="border-r px-2 py-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
                  Time
                </Ruler.Header>
                <Ruler.Ticks>
                  {({ unit, left }) => (
                    <div
                      className="absolute top-0 h-full border-l border-border/60 px-1 pt-1 font-mono text-[8px] text-muted-foreground"
                      style={{ left }}
                    >
                      {formatTime(unit)}
                    </div>
                  )}
                </Ruler.Ticks>
              </Ruler.Root>
              <Waveform.Root className="h-7 border-b bg-muted/15">
                <Waveform.Header className="flex items-center border-r px-2 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
                  Audio
                </Waveform.Header>
                <Waveform.Canvas
                  height={28}
                  color="rgb(56 189 248 / .5)"
                  backgroundColor="transparent"
                />
              </Waveform.Root>
              <Track.Root height={36} className="border-b bg-background/70">
                <Track.Header className="flex items-center border-r px-2 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
                  Cues
                </Track.Header>
                <Track.Content>
                  {cues.map((cue) => (
                    <TimelineCue
                      key={cue.id}
                      cue={cue}
                      selected={uiState.selectedCueIds.includes(cue.id)}
                    />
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
