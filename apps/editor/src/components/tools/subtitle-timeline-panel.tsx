import { useCallback, useEffect, useMemo } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { PlayheadModule, SnapTargetsModule, WaveformModule } from "@ptl/timeline-core";
import { Playhead, Ruler, Timeline, TimelineProvider, Track, Waveform } from "@ptl/timeline-react";
import { Button } from "@ptl/ui";

import { TimelineControls } from "./timeline-controls";
import { TimelineCue } from "./timeline-cue";
import { TimelineDecorations } from "./timeline-decorations";
import { TimelineMarqueeSelection } from "./timeline-marquee-selection";
import { TimelineRulerInteraction } from "./timeline-ruler-interaction";
import { TimelineSnapGuide } from "./timeline-snap-guide";
import { TimelineTrackCreate } from "./timeline-track-create";
import { timelinePlugin } from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

const formatTime = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const millis = value % 1_000;
  return `${hours > 0 ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
};

/** Timeline-package integration with waveform and selectable subtitle tracks. */
export const SubtitleTimelinePanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timelineFeature = platform.plugins.get(timelinePlugin);
  const timelineState = useStore(timelineFeature.state);
  const snappingEnabled = useStore(platform.settings.select(timelineFeature.settings.snapping));
  const gridSnappingEnabled = useStore(
    platform.settings.select(timelineFeature.settings.gridSnapping),
  );
  const snapThreshold = useStore(platform.settings.select(timelineFeature.settings.snapThreshold));
  const gridSizeMs = useStore(platform.settings.select(timelineFeature.settings.gridSize));
  const followPlayhead = useStore(
    platform.settings.select(timelineFeature.settings.followPlayhead),
  );
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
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
  const timeline = timelineFeature.timeline;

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
      ...timelineState.markers.map((marker) => ({
        id: marker.id,
        type: "marker",
        time: marker.position,
      })),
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
  }, [cues, timeline, timelineState.markers, uiState.playhead]);

  const snapPlayheadToMarker = useCallback(
    (position: number): number => {
      if (!snappingEnabled) return position;
      const threshold = Math.abs(timeline.pxToUnit(snapThreshold));
      const marker = timelineState.markers.reduce<
        (typeof timelineState.markers)[number] | undefined
      >(
        (closest, candidate) =>
          Math.abs(candidate.position - position) <
          Math.abs((closest?.position ?? Infinity) - position)
            ? candidate
            : closest,
        undefined,
      );
      return marker && Math.abs(marker.position - position) <= threshold
        ? marker.position
        : position;
    },
    [snapThreshold, snappingEnabled, timeline, timelineState.markers],
  );

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    playhead.setFollowPlayhead(followPlayhead);
  }, [followPlayhead, timeline]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    if (uiState.playing && !media) playhead.play(1);
    else playhead.pause();
  }, [media, uiState.playing, timeline]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    const subscription = playhead.getStore().subscribeNotify(() => {
      const position = playhead.getPosition();
      const editorPosition = subtitleTimeToMilliseconds(subtitle.editor.uiState.get().playhead);
      if (Math.abs(editorPosition - position) < 1) return;
      if (media) {
        void platform.actions.execute(subtitle.actions.setPlayhead, {
          position: millisecondsToSubtitleTime(position),
        });
        return;
      }
      const loop =
        timelineState.loopMode === "region"
          ? timelineState.loopRegion
          : timelineState.loopMode === "content"
            ? { start: 0, end: duration }
            : undefined;
      if (uiState.playing && loop && loop.end > loop.start && position >= loop.end) {
        playhead.setPosition(loop.start);
        void platform.actions.execute(subtitle.actions.setPlayhead, {
          position: millisecondsToSubtitleTime(loop.start),
        });
        return;
      }
      void platform.actions.execute(subtitle.actions.setPlayhead, {
        position: millisecondsToSubtitleTime(position),
      });
    });
    return () => subscription.dispose();
  }, [
    duration,
    media,
    platform.actions,
    subtitle.editor.uiState,
    subtitle.actions.setPlayhead,
    timeline,
    timelineState.loopMode,
    timelineState.loopRegion,
    uiState.playing,
  ]);

  useEffect(() => {
    const playhead = PlayheadModule.for(timeline);
    const position = subtitleTimeToMilliseconds(uiState.playhead);
    if (Math.round(playhead.getPosition()) !== Math.round(position)) {
      playhead.setPosition(position);
    }
    if (followPlayhead && uiState.playing) {
      timeline.setCurrentPosition(Math.max(0, position - timeline.getVisibleRange() / 2));
    }
  }, [followPlayhead, timeline, uiState.playhead, uiState.playing]);

  if (!documentState.document) {
    return (
      <TimelineProvider timeline={timeline}>
        <Timeline.Root className="bg-background text-xs text-foreground">
          <div className="grid min-h-0 flex-1 place-items-center p-4 text-center">
            <div>
              <p className="font-medium">No subtitle document</p>
              <p className="mt-1 text-muted-foreground">
                Create a document before adding cues to the timeline.
              </p>
              <Button
                size="sm"
                className="mt-3"
                onClick={() => void platform.actions.execute(subtitle.actions.newSubtitle)}
              >
                Create subtitle document
              </Button>
            </div>
          </div>
          <TimelineControls />
        </Timeline.Root>
      </TimelineProvider>
    );
  }

  return (
    <TimelineProvider timeline={timeline}>
      <Timeline.Root className="bg-background text-xs text-foreground">
        <Timeline.Layers className="min-h-0">
          <Timeline.Viewport className="overflow-hidden bg-background">
            <div className="min-w-full select-none">
              <Ruler.Root className="h-7 border-b bg-muted/30">
                <Ruler.Header className="border-r bg-background" />
                <div className="relative min-w-0 flex-1">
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
                  <TimelineRulerInteraction snap={snapPlayheadToMarker} />
                </div>
              </Ruler.Root>
              <Waveform.Root className="relative h-9 border-b bg-muted/10">
                <Waveform.Header className="border-r bg-background" />
                <Waveform.Canvas
                  height={36}
                  color="rgba(127, 127, 127, 0.45)"
                  backgroundColor="transparent"
                />
                <TimelineMarqueeSelection cues={cues} />
              </Waveform.Root>
              <Track.Root height={52} className="border-b bg-muted/5">
                <Track.Header className="flex items-center gap-2 overflow-hidden border-r bg-muted/35 px-2">
                  <span className="grid h-5 w-6 shrink-0 place-items-center rounded-sm bg-primary/15 text-[9px] font-bold text-primary">
                    V1
                  </span>
                  <span className="truncate text-[10px] font-medium">Subtitles</span>
                </Track.Header>
                <Track.Content>
                  <TimelineTrackCreate
                    snappingEnabled={snappingEnabled}
                    gridSnappingEnabled={gridSnappingEnabled}
                    snapThresholdPx={snapThreshold}
                    gridSizeMs={gridSizeMs}
                  />
                  {cues.map((cue) => (
                    <TimelineCue
                      key={cue.id}
                      cue={cue}
                      selected={uiState.selectedCueIds.includes(cue.id)}
                      snappingEnabled={snappingEnabled}
                      gridSnappingEnabled={gridSnappingEnabled}
                      snapThresholdPx={snapThreshold}
                      gridSizeMs={gridSizeMs}
                      onSnapChange={(position) =>
                        void platform.actions.execute(timelineFeature.actions.setSnapPosition, {
                          position,
                        })
                      }
                    />
                  ))}
                </Track.Content>
              </Track.Root>
            </div>
          </Timeline.Viewport>
          <Timeline.Overlay className="overflow-hidden">
            <TimelineDecorations state={timelineState} />
            <TimelineSnapGuide position={timelineState.snapPosition} />
            <Playhead.Root>
              <Playhead.Bar className="w-px bg-rose-500" />
              <Playhead.Head className="-ml-1.5 h-2.5 w-3 rounded-b-sm bg-rose-500" />
              <Playhead.Handle snap={snapPlayheadToMarker} />
            </Playhead.Root>
          </Timeline.Overlay>
        </Timeline.Layers>
        <TimelineControls />
      </Timeline.Root>
    </TimelineProvider>
  );
};
