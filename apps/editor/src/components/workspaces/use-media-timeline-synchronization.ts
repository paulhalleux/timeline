import { useEffect, useRef, type RefObject } from "react";

interface MediaLoop {
  readonly startMs: number;
  readonly endMs?: number;
}

interface UseMediaTimelineSynchronizationOptions {
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly mediaUrl?: string;
  readonly playing: boolean;
  readonly playbackRate: number;
  readonly positionMs: number;
  readonly seekRevision: number;
  readonly loop?: MediaLoop;
  readonly onPositionChange: (positionMs: number) => void;
  readonly onPlaybackRejected: () => void;
}

/**
 * Uses decoded media playback as the clock while preserving timeline-owned
 * seeking. Interactive timeline moves seek the element; decoded frames then
 * publish their precise media time back to the editor.
 */
export const useMediaTimelineSynchronization = ({
  mediaRef,
  mediaUrl,
  playing,
  playbackRate,
  positionMs,
  seekRevision,
  loop,
  onPositionChange,
  onPlaybackRejected,
}: UseMediaTimelineSynchronizationOptions): void => {
  const requestedPositionMs = useRef(positionMs);
  const appliedSeekRevision = useRef(seekRevision);
  const loopSeekPending = useRef(false);

  useEffect(() => {
    requestedPositionMs.current = positionMs;
  }, [positionMs]);

  useEffect(() => {
    loopSeekPending.current = false;
  }, [loop, mediaUrl]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    const nativeContentLoop = loop?.startMs === 0 && loop.endMs === undefined;
    element.loop = nativeContentLoop;
    return () => {
      element.loop = false;
    };
  }, [loop, mediaRef, mediaUrl]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    const interactiveSeek = appliedSeekRevision.current !== seekRevision;
    appliedSeekRevision.current = seekRevision;
    if (playing && !interactiveSeek) return;
    const targetSeconds = Math.max(0, requestedPositionMs.current / 1_000);
    if (Math.abs(element.currentTime - targetSeconds) > 0.005) {
      element.currentTime = targetSeconds;
    }
  }, [mediaRef, mediaUrl, playing, positionMs, seekRevision]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    element.playbackRate = playbackRate;
  }, [mediaRef, mediaUrl, playbackRate]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    if (!playing) {
      element.pause();
      return;
    }
    const targetSeconds = Math.max(0, requestedPositionMs.current / 1_000);
    if (Math.abs(element.currentTime - targetSeconds) > 0.05) {
      element.currentTime = targetSeconds;
    }
    void element.play().catch(onPlaybackRejected);
  }, [mediaRef, mediaUrl, onPlaybackRejected, playing]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element || !playing) return;

    let animationFrame = 0;
    let videoFrame = 0;
    const seekToLoopStart = (): void => {
      if (!loop || loop.endMs === undefined || loopSeekPending.current) return;
      loopSeekPending.current = true;
      element.currentTime = loop.startMs / 1_000;
      onPositionChange(loop.startMs);
    };
    const finishLoopSeek = (): void => {
      if (!loopSeekPending.current) return;
      loopSeekPending.current = false;
      onPositionChange(element.currentTime * 1_000);
      if (playing && element.paused) {
        void element.play().catch(onPlaybackRejected);
      }
    };
    const publish = (): void => {
      if (loopSeekPending.current) return;
      const nextPositionMs = element.currentTime * 1_000;
      if (loop?.endMs !== undefined && loop.endMs > loop.startMs) {
        if (nextPositionMs >= loop.endMs - 4) {
          seekToLoopStart();
          return;
        }
      }
      onPositionChange(nextPositionMs);
    };
    const handleEnded = (): void => {
      if (loop?.endMs !== undefined) seekToLoopStart();
    };

    element.addEventListener("seeked", finishLoopSeek);
    element.addEventListener("ended", handleEnded);

    const video = element instanceof HTMLVideoElement ? element : undefined;
    if (video?.requestVideoFrameCallback) {
      const tick: VideoFrameRequestCallback = () => {
        publish();
        videoFrame = video.requestVideoFrameCallback(tick);
      };
      videoFrame = video.requestVideoFrameCallback(tick);
      return () => {
        video.cancelVideoFrameCallback(videoFrame);
        element.removeEventListener("seeked", finishLoopSeek);
        element.removeEventListener("ended", handleEnded);
      };
    }

    const tick = (): void => {
      publish();
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animationFrame);
      element.removeEventListener("seeked", finishLoopSeek);
      element.removeEventListener("ended", handleEnded);
    };
  }, [loop, mediaRef, mediaUrl, onPlaybackRejected, onPositionChange, playing]);
};
