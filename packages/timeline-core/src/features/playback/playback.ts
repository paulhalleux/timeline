import {
  defineTimelineFeature,
  featureOptions,
  isSameShallow,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
  watch,
} from "../../core/index.ts";
import { describeInvalidRange } from "../../time/index.ts";
import { type CursorApi, cursorFeature, type CursorState } from "../cursor/cursor.ts";

/** Tells how time passes while playing, such as on each frame. */
export interface PlaybackDriver {
  /**
   * @param onElapsed - Called again and again with the milliseconds passed since the last call.
   * @returns A function that stops.
   */
  start(onElapsed: (milliseconds: number) => void): () => void;
}

/**
 * Keeps what is played where it may be, such as within what was observed.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 * @remarks Playing into a limit waits there: it goes on once the limit lets it.
 */
export interface PlaybackLimit<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param time - A time.
   * @param timeline - The timeline.
   * @returns The nearest time that can be played.
   */
  limit(time: number, timeline: Timeline): number;
}

/** Options of {@link playbackFeature}. */
export interface PlaybackOptions {
  /**
   * What plays, while the timeline is active. Without it, playing is only told: the application, or a
   * media player, moves the cursor.
   */
  readonly playbackDriver?: PlaybackDriver | undefined;
  /** What can be played; everything without it. Playing pauses at its end. */
  readonly playbackRange?: TimeRange | undefined;
  /** Limits on what can be played, such as what was observed, by an id of their own. */
  readonly playbackLimits?: Readonly<Record<string, PlaybackLimit>> | undefined;
  /** How much of the timeline's unit a second is; what the time adapter says, or 1000, by default. */
  readonly unitsPerSecond?: number | undefined;
}

/** State {@link playbackFeature} keeps. */
export interface PlaybackState {
  readonly playing: boolean;
  /** How fast it plays: 1 as time passes, negative backwards. */
  readonly playbackRate: number;
  /** What is played again and again; `null` for nothing. */
  readonly loop: TimeRange | null;
}

/** Members {@link playbackFeature} adds to a timeline. */
export interface PlaybackApi {
  /**
   * @returns Whether it is playing.
   */
  isPlaying(): boolean;
  /** Plays from the cursor, or from the start of what can be played when it is at its end. */
  play(): void;
  /** Stops playing, leaving the cursor where it is. */
  pause(): void;
  /** Plays, or pauses. */
  togglePlaying(): void;
  /**
   * @param time - Where to move the cursor, as limits let it.
   */
  seek(time: number): void;
  /**
   * @param delta - How far to move the cursor, as limits let it.
   */
  seekBy(delta: number): void;
  /**
   * @param rate - How fast to play.
   */
  setPlaybackRate(rate: number): void;
  /**
   * @param range - What to play again and again; `null` for nothing.
   */
  setLoop(range: TimeRange | null): void;
  /**
   * Plays some time, as a driver does.
   *
   * @param milliseconds - How long passed.
   */
  advance(milliseconds: number): void;
}

/** What playback is read from. */
type PlaybackTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  CursorState & PlaybackState,
  PlaybackOptions
> &
  CursorApi;

const DEFAULT_UNITS_PER_SECOND = 1_000;

/**
 * @param timeline - A timeline.
 * @param time - A time.
 * @returns The nearest time that limits let be played, within what can be played or not.
 */
const applyLimits = (timeline: PlaybackTimeline, time: number): number =>
  Object.values(timeline.getOption("playbackLimits") ?? {}).reduce(
    (limited, limit) => limit.limit(limited, timeline),
    time,
  );

/**
 * @param timeline - A timeline.
 * @param time - A time.
 * @returns The nearest time that can be played.
 */
const clampTime = (timeline: PlaybackTimeline, time: number): number => {
  const range = timeline.getOption("playbackRange");
  const limited = applyLimits(timeline, time);

  return range === undefined ? limited : Math.min(Math.max(limited, range.start), range.end);
};

/**
 * Puts a time back in a loop.
 *
 * @param time - The time reached.
 * @param from - The time played from.
 * @param loop - The loop.
 * @returns The time, gone on from the other end of the loop when it passed one; a loop the cursor was
 * out of is left alone.
 */
const wrapInLoop = (time: number, from: number, loop: TimeRange | null): number => {
  if (loop === null || from < loop.start || from > loop.end) return time;
  if (time >= loop.start && time < loop.end) return time;

  const duration = loop.end - loop.start;
  const passed = (((time - loop.start) % duration) + duration) % duration;

  return loop.start + passed;
};

/** Where a timeline plays, between the times its unit allows. */
interface Position {
  /** The cursor it was shown as: moved since, it is no longer there. */
  readonly cursor: number;
  readonly exact: number;
}

/** Where each timeline plays: the cursor is at whole units, and parts of them add up. */
const positions = new WeakMap<PlaybackTimeline, Position>();

/**
 * @param timeline - A timeline.
 * @param cursor - Its cursor.
 * @returns Where it plays from.
 */
const getExact = (timeline: PlaybackTimeline, cursor: number | null): number => {
  const position = positions.get(timeline);

  return position !== undefined && position.cursor === cursor
    ? position.exact
    : (cursor ?? clampTime(timeline, 0));
};

/**
 * Plays some time.
 *
 * @param timeline - A timeline.
 * @param milliseconds - How long passed.
 */
const advance = (timeline: PlaybackTimeline, milliseconds: number): void => {
  const rate = timeline.getFeatureState("playbackRate");
  const adapter = timeline.getTimeAdapter();
  const perSecond =
    timeline.getOption("unitsPerSecond") ?? adapter.unitsPerSecond ?? DEFAULT_UNITS_PER_SECOND;
  const loop = timeline.getFeatureState("loop");
  const ends: boolean[] = [];

  timeline.batch(() => {
    timeline.setState("cursor", (cursor) => {
      const from = getExact(timeline, cursor);
      const passed = from + (milliseconds / 1_000) * perSecond * rate;
      const reached = wrapInLoop(passed, from, loop);
      const time = clampTime(timeline, reached);
      // Out of what can be played; what a limit holds back goes on later.
      ends.push(time !== applyLimits(timeline, reached));
      const shown = adapter.quantize?.(time) ?? time;
      positions.set(timeline, { cursor: shown, exact: time });

      return shown;
    });
    if (ends.includes(true)) timeline.setState("playing", false);
  });
};

/**
 * Playback: the cursor moves as time passes, or as a player does.
 *
 * @remarks It moves a cursor, and executes nothing. It knows no clock: what is live goes on while something
 * earlier is played.
 */
export const playbackFeature: TimelineFeature<{
  readonly state: PlaybackState;
  readonly options: PlaybackOptions;
  readonly api: PlaybackApi;
}> = defineTimelineFeature({
  name: "playback",
  dependencies: [cursorFeature],
  options: featureOptions<PlaybackOptions>(),
  state: {
    playing: { initial: () => false, scope: "session" },
    playbackRate: {
      initial: () => 1,
      scope: "session",
      check: (rate) =>
        Number.isFinite(rate) && rate !== 0 ? undefined : "It must be finite, and not 0.",
    },
    loop: {
      initial: (): PlaybackState["loop"] => null,
      scope: "session",
      isEqual: isSameShallow,
      check: (loop) => (loop === null ? undefined : describeInvalidRange(loop)),
    },
  },
  createTimeline: (timeline, { onActivate }): PlaybackApi => {
    const getRunning = (): PlaybackDriver | undefined =>
      timeline.getFeatureState("playing") ? timeline.getOption("playbackDriver") : undefined;

    onActivate(() => {
      let stop: (() => void) | undefined;

      const run = (driver: PlaybackDriver | undefined): void => {
        stop?.();
        stop = driver?.start((elapsed) => advance(timeline, elapsed));
      };
      const stopWatching = watch(timeline, getRunning, run);
      run(getRunning());

      return () => {
        stopWatching();
        stop?.();
      };
    });

    const seek = (time: number): void => timeline.setCursor(clampTime(timeline, time));
    const play = (): void => {
      const range = timeline.getOption("playbackRange");
      const isForward = timeline.getFeatureState("playbackRate") > 0;

      timeline.batch(() => {
        timeline.setState("cursor", (cursor) => {
          const position = clampTime(timeline, cursor ?? 0);
          if (range !== undefined && isForward && position >= range.end) return range.start;
          if (range !== undefined && !isForward && position <= range.start) return range.end;

          return position;
        });
        timeline.setState("playing", true);
      });
    };
    const pause = (): void => timeline.setState("playing", false);

    return {
      isPlaying: () => timeline.getFeatureState("playing"),
      play,
      pause,
      togglePlaying: () => {
        if (timeline.getFeatureState("playing")) pause();
        else play();
      },
      seek,
      seekBy: (delta) => seek((timeline.getFeatureState("cursor") ?? 0) + delta),
      setPlaybackRate: (rate) => timeline.setState("playbackRate", rate),
      setLoop: (range) => timeline.setState("loop", range),
      advance: (milliseconds) => advance(timeline, milliseconds),
    };
  },
});
