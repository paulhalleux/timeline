import type { RecordChange } from "./changes.ts";
import type { Diagnostic } from "./diagnostics.ts";
import type { TimelineItem, TimelineTrack } from "./records.ts";
import type { ContentReader } from "./timeline-types.ts";

/** Options of one update. */
export interface UpdateOptions {
  /** What it does, for people: shown in history, logs, and the like. */
  readonly label?: string;
  /** Where it comes from. Leave it out for what the application does. */
  readonly origin?: string;
  /**
   * Whether the features' `checkUpdate` hooks check it, and may refuse it; `true` by default. The
   * records themselves are always checked.
   */
  readonly check?: boolean;
  /** Makes it one step with the update before it, for history, when that one had the same key. */
  readonly mergeKey?: string;
}

/**
 * What an update makes of the records.
 *
 * @typeParam Track - Union of the track records.
 * @typeParam Item - Union of the item records.
 */
export interface ContentUpdate<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
> {
  /** Every track, as they would be. */
  readonly tracks: readonly Track[];
  /** Every item, as they would be. Those that do not change are the same records. */
  readonly items: readonly Item[];
  /** Every change, in order. */
  readonly changes: readonly RecordChange<Track, Item>[];
  /** Label the update was given. */
  readonly label?: string;
  /** Origin the update was given. */
  readonly origin?: string;
  /** Merge key the update was given. */
  readonly mergeKey?: string;
}

/** An update made, or proposed to the application. */
export interface RecordsUpdate extends ContentUpdate {
  /** The records before it. */
  readonly previous: Pick<ContentUpdate, "tracks" | "items">;
}

/**
 * Outcome of an update.
 *
 * @typeParam Result - What its recipe returned.
 */
export type MutationResult<Result> =
  | {
      readonly ok: true;
      /** What the recipe returned. */
      readonly value: Result;
      /** The changes made, or proposed to the application; none when the recipe changed nothing. */
      readonly changes: readonly RecordChange[];
    }
  | {
      readonly ok: false;
      /** Why it was refused. Nothing it did was kept. */
      readonly diagnostics: readonly Diagnostic[];
    };

/** An update a timeline refused: why, and what it was given. */
export interface UpdateRefusal extends Pick<UpdateOptions, "label" | "origin"> {
  readonly diagnostics: readonly Diagnostic[];
}

/** What a feature's `checkUpdate` hook receives. */
export interface UpdateContext {
  /** The records, as the update leaves them. */
  readonly reader: ContentReader;
  /** Every change it made, in order. */
  readonly changes: readonly RecordChange[];
  /** Origin it was given. */
  readonly origin: string | undefined;
}
