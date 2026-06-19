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
        headerOffsetPx: 112,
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
      <Timeline.Root className="bg-[#111318] text-xs text-zinc-200">
        <Timeline.Layers className="min-h-0">
          <Timeline.Viewport className="overflow-hidden bg-[#111318]">
            <div className="min-w-full select-none">
              <Ruler.Root className="h-7 border-b border-zinc-700/80 bg-[#181b21]">
                <Ruler.Header className="flex items-center border-r border-zinc-700/80 px-2.5 font-mono text-[9px] tabular-nums text-zinc-500">
                  {formatTime(subtitleTimeToMilliseconds(uiState.playhead))}
                </Ruler.Header>
                <Ruler.Ticks>
                  {({ unit, left }) => (
                    <div
                      className="absolute top-0 h-full border-l border-zinc-700/70 px-1.5 pt-1.5 font-mono text-[9px] text-zinc-500"
                      style={{ left }}
                    >
                      {formatTime(unit)}
                    </div>
                  )}
                </Ruler.Ticks>
              </Ruler.Root>
              <Waveform.Root className="h-10 border-b border-zinc-700/80 bg-[#15181d]">
                <Waveform.Header className="flex items-center gap-2 border-r border-zinc-700/80 px-2">
                  <span className="grid h-5 w-6 place-items-center rounded-sm bg-emerald-500/15 text-[9px] font-bold text-emerald-400">
                    A1
                  </span>
                  <span className="text-[10px] font-medium text-zinc-400">Waveform</span>
                </Waveform.Header>
                <Waveform.Canvas
                  height={40}
                  color="rgb(52 211 153 / .65)"
                  backgroundColor="transparent"
                />
              </Waveform.Root>
              <Track.Root height={58} className="border-b border-zinc-700/80 bg-[#12151a]">
                <Track.Header className="flex items-center gap-2 border-r border-zinc-700/80 px-2">
                  <span className="grid h-5 w-6 place-items-center rounded-sm bg-violet-500/20 text-[9px] font-bold text-violet-300">
                    V1
                  </span>
                  <span className="text-[10px] font-medium text-zinc-300">Subtitles</span>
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
              <Playhead.Bar className="w-px bg-rose-500" />
              <Playhead.Head className="-ml-1.5 h-2.5 w-3 rounded-b-sm bg-rose-500" />
              <Playhead.Handle />
            </Playhead.Root>
          </Timeline.Overlay>
        </Timeline.Layers>
        <TimelineControls />
      </Timeline.Root>
    </TimelineProvider>
  );
};
