import { useEffect, useRef, type RefObject } from "react";

const HARD_SEEK_DRIFT_MS = 750;
const TIMELINE_DISCONTINUITY_MS = 80;
const PLAYBACK_RATE_DRIFT_DEADBAND_MS = 30;
const PLAYBACK_RATE_CORRECTION_WINDOW_MS = 4_000;
const MIN_PLAYBACK_RATE = 0.95;
const MAX_PLAYBACK_RATE = 1.05;

interface TimelineSample {
  readonly positionMs: number;
  readonly sampledAt: number;
  readonly playing: boolean;
}

interface UseMediaTimelineSynchronizationOptions {
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly mediaUrl?: string;
  readonly playing: boolean;
  readonly positionMs: number;
  readonly seekRevision: number;
  readonly onPlaybackRejected: () => void;
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

/**
 * Keeps native media aligned to the timeline without making media events the
 * transport clock. Timeline jumps seek immediately; ordinary playback drift is
 * corrected gradually to avoid repeated decoder flushes.
 */
export const useMediaTimelineSynchronization = ({
  mediaRef,
  mediaUrl,
  playing,
  positionMs,
  seekRevision,
  onPlaybackRejected,
}: UseMediaTimelineSynchronizationOptions): void => {
  const previousSample = useRef<TimelineSample>();
  const previousSeekRevision = useRef(seekRevision);

  useEffect(() => {
    previousSample.current = undefined;
  }, [mediaUrl]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;
    if (playing) {
      void element.play().catch(onPlaybackRejected);
    } else {
      element.pause();
      element.playbackRate = 1;
    }
  }, [mediaRef, onPlaybackRejected, playing]);

  useEffect(() => {
    const element = mediaRef.current;
    if (!element) return;

    const sampledAt = performance.now();
    const currentSample = { positionMs, sampledAt, playing };
    const previous = previousSample.current;
    const interactiveSeek = previousSeekRevision.current !== seekRevision;
    previousSample.current = currentSample;
    previousSeekRevision.current = seekRevision;

    const driftMs = positionMs - element.currentTime * 1_000;
    const expectedTimelineDelta = previous ? sampledAt - previous.sampledAt : 0;
    const actualTimelineDelta = previous ? positionMs - previous.positionMs : 0;
    const timelineJumped =
      !previous ||
      interactiveSeek ||
      previous.playing !== playing ||
      !playing ||
      Math.abs(actualTimelineDelta - expectedTimelineDelta) > TIMELINE_DISCONTINUITY_MS;

    if (timelineJumped || Math.abs(driftMs) >= HARD_SEEK_DRIFT_MS) {
      element.currentTime = Math.max(0, positionMs / 1_000);
      element.playbackRate = 1;
      return;
    }

    const nextPlaybackRate =
      Math.abs(driftMs) <= PLAYBACK_RATE_DRIFT_DEADBAND_MS
        ? 1
        : clamp(
            1 + driftMs / PLAYBACK_RATE_CORRECTION_WINDOW_MS,
            MIN_PLAYBACK_RATE,
            MAX_PLAYBACK_RATE,
          );
    if (Math.abs(element.playbackRate - nextPlaybackRate) > 0.002) {
      element.playbackRate = nextPlaybackRate;
    }
  }, [mediaRef, mediaUrl, playing, positionMs, seekRevision]);
};
