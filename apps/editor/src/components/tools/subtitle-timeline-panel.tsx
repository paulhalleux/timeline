import { useEffect, useMemo, useState } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import {
  PlayheadModule,
  RulerModule,
  SnapTargetsModule,
  Timeline as TimelineCore,
  ViewportDragModule,
  WaveformModule,
} from "@ptl/timeline-core";
import { Playhead, Ruler, Timeline, TimelineProvider, Track, Waveform } from "@ptl/timeline-react";

import { TimelineControls } from "./timeline-controls";
import { TimelineCue } from "./timeline-cue";
import { TimelineSnapGuide } from "./timeline-snap-guide";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

const formatTime = (milliseconds: number): string =>
  `${String(Math.floor(Math.max(0, milliseconds) / 60_000)).padStart(2, "0")}:${String(
    Math.floor((Math.max(0, milliseconds) % 60_000) / 1_000),
  ).padStart(2, "0")}`;

/** Timeline-package integration with waveform and selectable subtitle tracks. */
export const SubtitleTimelinePanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const [snappingEnabled, setSnappingEnabled] = useState(true);
  const [snapPosition, setSnapPosition] = useState<number>();
  const track =
    documentState.document?.tracks.find((candidate) => candidate.id === uiState.activeTrackId) ??
    documentState.document?.tracks[0];
  const cues = useMemo(() => track?.cues ?? [], [track]);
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
        headerOffsetPx: 112,
        modules: [
          new RulerModule(),
          new WaveformModule(),
          new PlayheadModule(),
          new SnapTargetsModule(),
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
    SnapTargetsModule.for(timeline).setTargets([
      { id: "timeline.start", type: "boundary", time: 0 },
      {
        id: "timeline.playhead",
        type: "playhead",
        time: subtitleTimeToMilliseconds(uiState.playhead),
      },
      ...cues.flatMap((cue) => [
        {
          id: `${cue.id}.start`,
          type: "cue",
          time: subtitleTimeToMilliseconds(cue.timing.start),
        },
        {
          id: `${cue.id}.end`,
          type: "cue",
          time: subtitleTimeToMilliseconds(cue.timing.end),
        },
      ]),
    ]);
  }, [cues, timeline, uiState.playhead]);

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
      <Timeline.Root className="bg-background text-xs text-foreground">
        <Timeline.Layers className="min-h-0">
          <Timeline.Viewport className="overflow-hidden bg-background">
            <div className="min-w-full select-none">
              <Ruler.Root className="h-7 border-b bg-muted/30">
                <Ruler.Header className="flex items-center overflow-hidden border-r bg-muted px-2.5 font-mono text-[9px] tabular-nums text-muted-foreground">
                  {formatTime(subtitleTimeToMilliseconds(uiState.playhead))}
                </Ruler.Header>
                <Ruler.Ticks>
                  {({ unit, left }) => (
                    <div
                      className="absolute top-0 h-full border-l border-border/70 px-1.5 pt-1.5 font-mono text-[9px] text-muted-foreground"
                      style={{ left }}
                    >
                      {formatTime(unit)}
                    </div>
                  )}
                </Ruler.Ticks>
              </Ruler.Root>
              <Waveform.Root className="h-9 border-b bg-muted/10">
                <Waveform.Header className="flex items-center gap-2 overflow-hidden border-r bg-muted/50 px-2">
                  <span className="grid h-5 w-6 shrink-0 place-items-center rounded-sm bg-emerald-500/15 text-[9px] font-bold text-emerald-500">
                    A1
                  </span>
                  <span className="truncate text-[10px] font-medium text-muted-foreground">
                    Waveform
                  </span>
                </Waveform.Header>
                <Waveform.Canvas
                  height={36}
                  color="rgba(127, 127, 127, 0.45)"
                  backgroundColor="transparent"
                />
              </Waveform.Root>
              <Track.Root height={52} className="border-b bg-muted/5">
                <Track.Header className="flex items-center gap-2 overflow-hidden border-r bg-muted/35 px-2">
                  <span className="grid h-5 w-6 shrink-0 place-items-center rounded-sm bg-primary/15 text-[9px] font-bold text-primary">
                    V1
                  </span>
                  <span className="truncate text-[10px] font-medium">Subtitles</span>
                </Track.Header>
                <Track.Content>
                  {cues.map((cue) => (
                    <TimelineCue
                      key={cue.id}
                      cue={cue}
                      selected={uiState.selectedCueIds.includes(cue.id)}
                      snappingEnabled={snappingEnabled}
                      onSnapChange={setSnapPosition}
                    />
                  ))}
                </Track.Content>
              </Track.Root>
            </div>
          </Timeline.Viewport>
          <Timeline.Overlay className="overflow-hidden">
            <TimelineSnapGuide position={snapPosition} />
            <Playhead.Root>
              <Playhead.Bar className="w-px bg-rose-500" />
              <Playhead.Head className="-ml-1.5 h-2.5 w-3 rounded-b-sm bg-rose-500" />
              <Playhead.Handle />
            </Playhead.Root>
          </Timeline.Overlay>
        </Timeline.Layers>
        <TimelineControls
          duration={duration}
          snappingEnabled={snappingEnabled}
          onSnappingEnabledChange={setSnappingEnabled}
        />
      </Timeline.Root>
    </TimelineProvider>
  );
};
