import type { PlaybackDriver, TimelineClock } from "@timeline/core";

/** Options of {@link createSystemClock}. */
export interface SystemClockOptions {
  /** How often it tells the time, in milliseconds; 1000 by default. */
  readonly interval?: number;
  /**
   * @returns The current time, in the timeline's unit; milliseconds since the Unix epoch by default, such
   * as those of a server, corrected.
   */
  readonly now?: () => number;
}

/**
 * Creates a clock that tells the time of the environment.
 *
 * @param options - How often, and which time.
 * @returns The clock. Those who listen share one timer, which runs while someone does.
 */
export const createSystemClock = ({
  interval = 1_000,
  now = () => Date.now(),
}: SystemClockOptions = {}): TimelineClock => {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const tell = (): void => {
    for (const listener of listeners) listener();
  };

  return {
    now,
    subscribe: (listener) => {
      const entry = (): void => listener();
      listeners.add(entry);
      timer ??= setInterval(tell, interval);

      return () => {
        listeners.delete(entry);
        if (listeners.size > 0) return;

        clearInterval(timer);
        timer = undefined;
      };
    },
  };
};

/** Longest time played at once, in milliseconds: a page in the background has no frames. */
const MAX_ELAPSED = 250;

/** Plays on each animation frame. */
export const animationFrameDriver: PlaybackDriver = {
  start: (onElapsed) => {
    let last = performance.now();
    let frame = requestAnimationFrame(function play(time) {
      frame = requestAnimationFrame(play);
      const elapsed = Math.min(MAX_ELAPSED, Math.max(0, time - last));
      last = time;
      onElapsed(elapsed);
    });

    return () => cancelAnimationFrame(frame);
  },
};
