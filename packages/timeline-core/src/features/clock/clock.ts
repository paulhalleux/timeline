import {
  defineTimelineFeature,
  featureOptions,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  watch,
} from "../../core/index.ts";

/** Where the current time comes from, in the timeline's unit. */
export interface TimelineClock {
  /**
   * @returns The current time.
   */
  now(): number;
  /**
   * @param listener - Called when the current time changes.
   * @returns A function that stops listening.
   */
  subscribe(listener: () => void): () => void;
}

/** A clock that tells the time it is given, for tests and simulations. */
export interface ManualClock extends TimelineClock {
  /**
   * @param time - The current time.
   */
  set(time: number): void;
  /**
   * @param duration - How far to move it.
   */
  advance(duration: number): void;
}

/**
 * Creates a clock that tells the time it is given.
 *
 * @param time - The time it starts at; 0 by default.
 * @returns The clock.
 */
export const createManualClock = (time = 0): ManualClock => {
  const listeners = new Set<() => void>();
  let current = time;

  const set = (next: number): void => {
    current = next;
    for (const listener of listeners) listener();
  };

  return {
    now: () => current,
    subscribe: (listener) => {
      // Wrapped, so that one function can listen several times.
      const entry = (): void => listener();
      listeners.add(entry);

      return () => {
        listeners.delete(entry);
      };
    },
    set,
    advance: (duration) => set(current + duration),
  };
};

/**
 * Reacts to the current time changing, such as by moving the range shown.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface TickHandler<Timeline extends TimelineCore = TimelineCore> {
  /**
   * Called as part of the change.
   *
   * @param now - The current time.
   * @param timeline - The timeline.
   */
  onTick(now: number, timeline: Timeline): void;
}

/** Options of {@link clockFeature}. */
export interface ClockOptions {
  /** Where the current time comes from. It can be another one at any time. */
  readonly clock?: TimelineClock | undefined;
  /** What reacts to the current time changing, by an id of its own. */
  readonly tickHandlers?: Readonly<Record<string, TickHandler>> | undefined;
}

/** State {@link clockFeature} keeps. */
export interface ClockState {
  /** The current time, as the clock last told it; `null` while it did not. */
  readonly now: number | null;
}

/** Members {@link clockFeature} adds to a timeline. */
export interface ClockApi {
  /**
   * @returns The current time, as the clock last told it; `null` while it did not.
   */
  getNow(): number | null;
}

/** What the current time is read from: a timeline with {@link clockFeature}. */
export type ClockTimeline = TimelineCore<TimelineTrack, TimelineItem, ClockState, ClockOptions>;

/**
 * Tells a timeline the current time.
 *
 * @param timeline - The timeline.
 * @param now - The current time.
 */
const tick = (timeline: ClockTimeline, now: number): void => {
  timeline.batch(() => {
    timeline.setState("now", now);

    for (const handler of Object.values(timeline.getOption("tickHandlers") ?? {})) {
      handler.onTick(now, timeline);
    }
  });
};

/**
 * Clock: the current time, from the clock the application gives, while the timeline is active.
 *
 * @remarks The current time is session state: ticks change no content, and only what reads it is computed
 * again. It is neither the cursor, nor how far items are known to extend.
 */
export const clockFeature: TimelineFeature<{
  readonly state: ClockState;
  readonly options: ClockOptions;
  readonly api: ClockApi;
}> = defineTimelineFeature({
  name: "clock",
  options: featureOptions<ClockOptions>(),
  state: {
    now: {
      initial: (): ClockState["now"] => null,
      scope: "session",
      check: (now) => (now === null || Number.isFinite(now) ? undefined : "It must be finite."),
    },
  },
  createTimeline: (timeline, { onActivate }): ClockApi => {
    onActivate(() => {
      let disconnect: (() => void) | undefined;

      const connect = (): void => {
        disconnect?.();
        const clock = timeline.getOption("clock");
        disconnect = clock?.subscribe(() => tick(timeline, clock.now()));
        if (clock !== undefined) tick(timeline, clock.now());
      };
      const stopWatching = watch(timeline, () => timeline.getOption("clock"), connect);
      connect();

      return () => {
        stopWatching();
        disconnect?.();
      };
    });

    return { getNow: () => timeline.getFeatureState("now") };
  },
});
