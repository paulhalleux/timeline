import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { subtitlePlugin } from "@subtitle/platform";
import { usePlatform } from "@ptl/platform-react";
import { PlayheadModule } from "@ptl/timeline-core";

import { SubtitlePreviewScene } from "./subtitle-preview-scene";
import { EditorMediaPlayer } from "./editor-media-player";
import { createCueTrackUrl } from "@/platform/subtitle-captions";
import { timelinePlugin } from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

/** Media player workspace with canonical subtitle preview output. */
export const SubtitleEditorWorkspace = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timeline = platform.plugins.get(timelinePlugin);
  const timelineState = useStore(timeline.state);
  const followPlayhead = useStore(platform.settings.select(timeline.settings.followPlayhead));
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const mediaElement = useRef<HTMLMediaElement>(null);
  const lastMediaClockMs = useRef<number>();
  const pendingMediaSeekMs = useRef<number>();
  const [mediaError, setMediaError] = useState<string>();
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );
  const cueTrackUrl = useMemo(() => createCueTrackUrl(cues), [cues]);
  const publishMediaPosition = useCallback(
    (position: number): void => {
      const playhead = PlayheadModule.for(timeline.timeline);
      playhead.setPosition(position);
      if (followPlayhead && uiState.playing) {
        timeline.timeline.setCurrentPosition(
          Math.max(0, position - timeline.timeline.getVisibleRange() / 2),
        );
      }
      lastMediaClockMs.current = position;
      subtitle.editor.setPlayhead(millisecondsToSubtitleTime(position));
    },
    [followPlayhead, subtitle.editor, timeline.timeline, uiState.playing],
  );
  const synchronizeSeeked = (element: HTMLMediaElement): void => {
    pendingMediaSeekMs.current = undefined;
    publishMediaPosition(element.currentTime * 1_000);
  };

  useEffect(() => {
    setMediaError(undefined);
    lastMediaClockMs.current = undefined;
    pendingMediaSeekMs.current = undefined;
  }, [media?.url]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element) return;
    if (uiState.playing) {
      void element.play().catch(() => subtitle.editor.setPlaying(false));
    } else element.pause();
  }, [subtitle.editor, uiState.playing]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element || !Number.isFinite(element.duration)) return;
    const positionMs = subtitleTimeToMilliseconds(uiState.playhead);
    if (Math.abs((lastMediaClockMs.current ?? Infinity) - positionMs) < 1) return;
    const positionSeconds = positionMs / 1_000;
    if (Math.abs(element.currentTime - positionSeconds) > 0.01) {
      pendingMediaSeekMs.current = positionMs;
      element.currentTime = positionSeconds;
    }
  }, [uiState.playhead, uiState.playing]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element || !uiState.playing) return;
    let animationFrame = 0;
    let videoFrame = 0;
    const synchronize = (): void => {
      if (pendingMediaSeekMs.current !== undefined) return;
      const duration = Number.isFinite(element.duration) ? element.duration * 1_000 : 0;
      const loop =
        timelineState.loopMode === "region"
          ? timelineState.loopRegion
          : timelineState.loopMode === "content"
            ? { start: 0, end: duration }
            : undefined;
      let position = element.currentTime * 1_000;
      if (loop && loop.end > loop.start && position >= loop.end) {
        position = loop.start;
        pendingMediaSeekMs.current = position;
        element.currentTime = loop.start / 1_000;
      }
      publishMediaPosition(position);
    };
    const video = element instanceof HTMLVideoElement ? element : undefined;
    if (video?.requestVideoFrameCallback) {
      const tick = (): void => {
        synchronize();
        videoFrame = video.requestVideoFrameCallback(tick);
      };
      videoFrame = video.requestVideoFrameCallback(tick);
      return () => video.cancelVideoFrameCallback(videoFrame);
    }
    const tick = (): void => {
      synchronize();
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, [
    media?.url,
    followPlayhead,
    publishMediaPosition,
    subtitle.editor,
    timeline.timeline,
    timelineState.loopMode,
    timelineState.loopRegion,
    uiState.playing,
  ]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element || !uiState.playing) return;
    const duration = Number.isFinite(element.duration) ? element.duration * 1_000 : 0;
    const loop =
      timelineState.loopMode === "region"
        ? timelineState.loopRegion
        : timelineState.loopMode === "content"
          ? { start: 0, end: duration }
          : undefined;
    if (!loop || loop.end <= loop.start) return;

    let timer = 0;
    let animationFrame = 0;
    let disposed = false;
    const seekToLoopStart = (): void => {
      if (disposed) return;
      pendingMediaSeekMs.current = loop.start;
      element.currentTime = loop.start / 1_000;
      publishMediaPosition(loop.start);
      schedule();
    };
    const waitForBoundary = (): void => {
      if (disposed) return;
      if (element.currentTime * 1_000 >= loop.end - 8) {
        seekToLoopStart();
        return;
      }
      animationFrame = requestAnimationFrame(waitForBoundary);
    };
    const schedule = (): void => {
      window.clearTimeout(timer);
      cancelAnimationFrame(animationFrame);
      if (disposed || element.paused) return;
      const remaining = loop.end - element.currentTime * 1_000;
      if (remaining <= 8) {
        seekToLoopStart();
        return;
      }
      const leadTime = 24;
      timer = window.setTimeout(
        waitForBoundary,
        Math.max(0, remaining / Math.max(0.01, element.playbackRate) - leadTime),
      );
    };
    element.addEventListener("seeked", schedule);
    element.addEventListener("ratechange", schedule);
    schedule();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(animationFrame);
      element.removeEventListener("seeked", schedule);
      element.removeEventListener("ratechange", schedule);
    };
  }, [
    media?.url,
    followPlayhead,
    publishMediaPosition,
    subtitle.editor,
    timeline.timeline,
    timelineState.loopMode,
    timelineState.loopRegion,
    uiState.playing,
  ]);

  return (
    <section className="relative flex h-full min-h-0 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,hsl(var(--muted)/0.18),transparent_65%)]">
      {media ? (
        <EditorMediaPlayer
          media={media}
          mediaRef={mediaElement}
          cueTrackUrl={cueTrackUrl}
          playing={uiState.playing}
          overlay={
            documentState.document ? (
              <SubtitlePreviewScene
                document={documentState.document}
                time={uiState.playhead}
                onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
              />
            ) : undefined
          }
          onPlayingChange={(playing) => subtitle.editor.setPlaying(playing)}
          onSeeked={synchronizeSeeked}
          onError={setMediaError}
        />
      ) : (
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full border bg-muted/40 text-xl">
            ▶
          </div>
          <p className="text-sm font-medium">No media loaded</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Open audio or video from the Cues panel to start editing.
          </p>
        </div>
      )}
      {mediaError ? (
        <div className="absolute top-3 rounded-md border border-destructive/40 bg-background/95 px-3 py-2 text-xs text-destructive shadow">
          {mediaError}
        </div>
      ) : null}
      {!media && documentState.document ? (
        <SubtitlePreviewScene
          document={documentState.document}
          time={uiState.playhead}
          onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
        />
      ) : null}
    </section>
  );
};
