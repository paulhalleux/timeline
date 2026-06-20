import { useEffect, useRef, type RefObject } from "react";

interface MediaLoop {
  readonly startMs: number;
  readonly endMs: number;
}

interface UseMediaTimelineSynchronizationOptions {
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly mediaUrl?: string;
  readonly playing: boolean;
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
  positionMs,
  seekRevision,
  loop,
  onPositionChange,
  onPlaybackRejected,
}: UseMediaTimelineSynchronizationOptions): void => {
  const requestedPositionMs = useRef(positionMs);
  const appliedSeekRevision = useRef(seekRevision);

  useEffect(() => {
    requestedPositionMs.current = positionMs;
  }, [positionMs]);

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
    const publish = (mediaTimeSeconds: number): void => {
      let nextPositionMs = mediaTimeSeconds * 1_000;
      if (loop && loop.endMs > loop.startMs && nextPositionMs >= loop.endMs) {
        nextPositionMs = loop.startMs;
        element.currentTime = loop.startMs / 1_000;
      }
      onPositionChange(nextPositionMs);
    };

    const video = element instanceof HTMLVideoElement ? element : undefined;
    if (video?.requestVideoFrameCallback) {
      const tick: VideoFrameRequestCallback = (_now, metadata) => {
        publish(metadata.mediaTime);
        videoFrame = video.requestVideoFrameCallback(tick);
      };
      videoFrame = video.requestVideoFrameCallback(tick);
      return () => video.cancelVideoFrameCallback(videoFrame);
    }

    const tick = (): void => {
      publish(element.currentTime);
      animationFrame = requestAnimationFrame(tick);
    };
    animationFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animationFrame);
  }, [loop, mediaRef, mediaUrl, onPositionChange, playing]);
};
