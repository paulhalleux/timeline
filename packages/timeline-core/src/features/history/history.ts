import {
  type Content,
  type ContentChange,
  defineTimelineFeature,
  featureOptions,
  type RecordsUpdate,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";

/** Origin of the updates this feature makes. */
export const HISTORY_ORIGIN = "history";

/** The records at some time. */
type Records = Pick<Content, "tracks" | "items">;

/** A step that can be undone. */
export interface HistoryEntry {
  /** What it did, for people. */
  readonly label: string | undefined;
  readonly before: Records;
  readonly after: Records;
  /** Key of the updates that made it: the next one with the same is part of it. */
  readonly mergeKey?: string | undefined;
}

/** What is done to a step. */
type HistoryAction = "record" | "undo" | "redo";

/** Steps done and undone. */
export interface HistoryModel {
  /** Steps that can be undone, the last one last. */
  readonly past: readonly HistoryEntry[];
  /** Steps that can be done again, the next one last. */
  readonly future: readonly HistoryEntry[];
  /** What was proposed to the application, until it gives records. */
  readonly pending: { readonly action: HistoryAction; readonly entry: HistoryEntry } | null;
}

/** State {@link historyFeature} keeps. */
export interface HistoryState {
  readonly history: HistoryModel;
}

/**
 * Decides which updates are steps.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface HistoryRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param update - An update.
   * @param timeline - The timeline.
   * @returns Whether the rule lets it be a step. It is when every rule does: one that is not clears the
   * history, which could not be undone through it.
   */
  shouldRecord(update: RecordsUpdate, timeline: Timeline): boolean;
}

/** Options of {@link historyFeature}. */
export interface HistoryOptions {
  /** How many steps can be undone; 100 by default. */
  readonly historyLimit?: number | undefined;
  /** Rules deciding which updates are steps, by an id of their own; all without them. */
  readonly historyRules?: Readonly<Record<string, HistoryRule>> | undefined;
}

/** Members {@link historyFeature} adds to a timeline. */
export interface HistoryApi {
  /**
   * Undoes the last step.
   *
   * @returns Whether there was one to undo.
   */
  undo(): boolean;
  /**
   * Does the last step undone again.
   *
   * @returns Whether there was one.
   */
  redo(): boolean;
  /**
   * @returns Whether there is a step to undo.
   */
  canUndo(): boolean;
  /**
   * @returns Whether there is a step to do again.
   */
  canRedo(): boolean;
  /**
   * @returns The steps done and undone.
   */
  getHistory(): HistoryModel;
  /** Forgets every step. */
  clearHistory(): void;
}

/** What history is read from. */
type HistoryTimeline = TimelineCore<TimelineTrack, TimelineItem, HistoryState, HistoryOptions>;

const EMPTY_HISTORY: HistoryModel = Object.freeze({
  past: Object.freeze([]),
  future: Object.freeze([]),
  pending: null,
});

const DEFAULT_LIMIT = 100;

/**
 * @param left - Records.
 * @param right - Others.
 * @returns Whether they hold the same, in the same order.
 */
const isSameRecords = (left: Records, right: Records): boolean =>
  left.tracks.length === right.tracks.length &&
  left.items.length === right.items.length &&
  left.tracks.every((track, index) => {
    const other = right.tracks[index];

    return track === other || (track.id === other?.id && Object.is(track.data, other.data));
  }) &&
  left.items.every((item, index) => {
    const other = right.items[index];

    return (
      item === other ||
      (item.id === other?.id && item.trackId === other.trackId && Object.is(item.data, other.data))
    );
  });

/**
 * Does something to a step.
 *
 * @param history - The history.
 * @param action - What.
 * @param entry - The step.
 * @returns The history after it.
 */
const apply = (
  { past, future }: HistoryModel,
  action: HistoryAction,
  entry: HistoryEntry,
): HistoryModel => {
  switch (action) {
    case "record": {
      const last = past.at(-1);
      // Not once something was undone: a new step forgets it.
      const joins =
        last?.mergeKey !== undefined && last.mergeKey === entry.mergeKey && future.length === 0;

      return {
        past: joins ? [...past.slice(0, -1), { ...entry, before: last.before }] : [...past, entry],
        future: [],
        pending: null,
      };
    }
    case "undo":
      return { past: past.slice(0, -1), future: [...future, entry], pending: null };
    case "redo":
      return { past: [...past, entry], future: future.slice(0, -1), pending: null };
  }
};

/**
 * Keeps the history in step with what the application gives: what it was proposed becomes a step, and
 * anything else, which no step leads to, clears it.
 *
 * @param history - The history.
 * @param change - A change of content.
 * @returns The history.
 */
const followGiven = (history: HistoryModel, { current, cause }: ContentChange): HistoryModel => {
  if (cause === "update" || history === EMPTY_HISTORY) return history;

  const { pending } = history;
  if (pending === null) return EMPTY_HISTORY;

  const { action, entry } = pending;
  const target = action === "undo" ? entry.before : entry.after;

  return isSameRecords(current, target) ? apply(history, action, entry) : EMPTY_HISTORY;
};

/**
 * @param timeline - A timeline.
 * @param update - An update.
 * @returns Whether it is a step.
 */
const isStep = (timeline: HistoryTimeline, update: RecordsUpdate): boolean =>
  Object.values(timeline.getOption("historyRules") ?? {}).every((rule) =>
    rule.shouldRecord(update, timeline),
  );

/**
 * History: updates undone and done again.
 *
 * @remarks A step is an update, and so a gesture is one, whatever it previewed; nothing else is. An update
 * proposed to the application holding the records is a step once it gives them back, and records it
 * gives otherwise clear the history: undoing through them would overwrite them.
 */
export const historyFeature: TimelineFeature<{
  readonly state: HistoryState;
  readonly options: HistoryOptions;
  readonly api: HistoryApi;
}> = defineTimelineFeature({
  name: "history",
  options: featureOptions<HistoryOptions>(),
  state: {
    history: { initial: () => EMPTY_HISTORY, scope: "session", reconcile: followGiven },
  },
  createTimeline: (timeline, { onDispose }): HistoryApi => {
    // The step being undone or done again, while its update is made.
    let replayed: { readonly action: HistoryAction; readonly entry: HistoryEntry } | undefined;

    onDispose(
      timeline.subscribeUpdates((update) => {
        const { tracks, items, label, mergeKey, previous } = update;
        const after = { tracks, items };
        const done = replayed ?? {
          action: "record" as const,
          entry: { label, before: previous, after, mergeKey },
        };
        const limit = timeline.getOption("historyLimit") ?? DEFAULT_LIMIT;
        // What is only proposed is not a step yet.
        const isMade = isSameRecords(
          { tracks: timeline.getTracks(), items: timeline.getItems() },
          after,
        );

        timeline.setState("history", (history) => {
          if (replayed === undefined && !isStep(timeline, update)) return EMPTY_HISTORY;
          if (!isMade) return { ...history, pending: done };

          const next = apply(history, done.action, done.entry);

          return { ...next, past: next.past.slice(-limit) };
        });
      }),
    );

    const replay = (action: "undo" | "redo"): boolean => {
      const { past, future } = timeline.getFeatureState("history");
      const entry = action === "undo" ? past.at(-1) : future.at(-1);
      if (entry === undefined) return false;

      replayed = { action, entry };
      try {
        const result = timeline.update(
          (draft) => draft.replaceRecords(action === "undo" ? entry.before : entry.after),
          // It only puts back what was: what may not be done now was done then.
          {
            ...(entry.label === undefined ? {} : { label: entry.label }),
            origin: HISTORY_ORIGIN,
            check: false,
          },
        );

        return result.ok;
      } finally {
        replayed = undefined;
      }
    };

    return {
      undo: () => replay("undo"),
      redo: () => replay("redo"),
      canUndo: () => timeline.getFeatureState("history").past.length > 0,
      canRedo: () => timeline.getFeatureState("history").future.length > 0,
      getHistory: () => timeline.getFeatureState("history"),
      clearHistory: () => timeline.setState("history", EMPTY_HISTORY),
    };
  },
});
