import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { subtitlePlugin } from "@subtitle/platform";
import { usePlatform } from "@ptl/platform-react";

import { SubtitlePreviewScene } from "./subtitle-preview-scene";
import { createCueTrackUrl } from "@/platform/subtitle-captions";
import { timelinePlugin } from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

/** Media player workspace with canonical subtitle preview output. */
export const SubtitleEditorWorkspace = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timeline = platform.plugins.get(timelinePlugin);
  const timelineState = useStore(timeline.state);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const mediaElement = useRef<HTMLMediaElement>(null);
  const lastMediaClockMs = useRef<number>();
  const [mediaError, setMediaError] = useState<string>();
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );
  const cueTrackUrl = useMemo(() => createCueTrackUrl(cues), [cues]);
  const synchronizePausedSeek = (element: HTMLMediaElement): void => {
    if (!uiState.playing) {
      const position = element.currentTime * 1_000;
      lastMediaClockMs.current = position;
      subtitle.editor.setPlayhead(millisecondsToSubtitleTime(position));
    }
  };

  useEffect(() => {
    setMediaError(undefined);
    lastMediaClockMs.current = undefined;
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
      element.currentTime = positionSeconds;
    }
  }, [uiState.playhead, uiState.playing]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element || !uiState.playing) return;
    let animationFrame = 0;
    let videoFrame = 0;
    const synchronize = (): void => {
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
        element.currentTime = loop.start / 1_000;
      }
      lastMediaClockMs.current = position;
      subtitle.editor.setPlayhead(millisecondsToSubtitleTime(position));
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
    subtitle.editor,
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
      element.currentTime = loop.start / 1_000;
      lastMediaClockMs.current = loop.start;
      subtitle.editor.setPlayhead(millisecondsToSubtitleTime(loop.start));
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
    subtitle.editor,
    timelineState.loopMode,
    timelineState.loopRegion,
    uiState.playing,
  ]);

  return (
    <section className="relative flex h-full min-h-0 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,hsl(var(--muted)/0.18),transparent_65%)]">
      {media?.kind === "video" ? (
        <video
          key={media.url}
          ref={mediaElement as React.RefObject<HTMLVideoElement>}
          src={media.url}
          controls
          aria-label={media.name}
          className="max-h-full max-w-full bg-black shadow-2xl"
          onPlay={() => subtitle.editor.setPlaying(true)}
          onPause={() => subtitle.editor.setPlaying(false)}
          onSeeked={(event) => synchronizePausedSeek(event.currentTarget)}
          onError={() => setMediaError("This browser could not decode the imported video.")}
        >
          <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
        </video>
      ) : media ? (
        <div className="w-full max-w-xl rounded-lg border bg-card p-6 shadow-lg">
          <p className="mb-4 truncate text-center text-sm font-medium">{media.name}</p>
          <audio
            ref={mediaElement as React.RefObject<HTMLAudioElement>}
            src={media.url}
            controls
            aria-label={media.name}
            className="w-full"
            onPlay={() => subtitle.editor.setPlaying(true)}
            onPause={() => subtitle.editor.setPlaying(false)}
            onSeeked={(event) => synchronizePausedSeek(event.currentTarget)}
            onError={() => setMediaError("This browser could not decode the imported audio.")}
          >
            <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
          </audio>
        </div>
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
      {documentState.document ? (
        <SubtitlePreviewScene
          document={documentState.document}
          time={uiState.playhead}
          onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
        />
      ) : null}
    </section>
  );
};
