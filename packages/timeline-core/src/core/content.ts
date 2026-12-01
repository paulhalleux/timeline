import { DATA_CODES, type Diagnostic } from "./diagnostics.ts";
import { TimelineDataError } from "./errors.ts";
import type { TimelineItem, TimelineTrack } from "./records.ts";
import { isSameList } from "./utils.ts";

/** The records of a timeline, indexed. Each part keeps its identity while it holds the same. */
export interface Content {
  readonly tracks: readonly TimelineTrack[];
  readonly items: readonly TimelineItem[];
  readonly tracksById: ReadonlyMap<string, TimelineTrack>;
  readonly itemsById: ReadonlyMap<string, TimelineItem>;
  readonly itemsByTrack: ReadonlyMap<string, readonly TimelineItem[]>;
}

/** A change of content, as the state features keep is reconciled with it. */
export interface ContentChange {
  readonly previous: Content;
  readonly current: Content;
  /** Whether an update made it (`"update"`), or the application gave other records (`"given"`). */
  readonly cause: "update" | "given";
}

/** Checks the records a timeline is given. */
export interface RecordChecks {
  /** Tells what is wrong with a new or changed track. */
  readonly checkTrack: (track: TimelineTrack) => readonly Diagnostic[];
  /** Tells what is wrong with a new or changed item. */
  readonly checkItem: (item: TimelineItem) => readonly Diagnostic[];
}

/** Content without records. */
export const EMPTY_CONTENT: Content = Object.freeze({
  tracks: Object.freeze([]),
  items: Object.freeze([]),
  tracksById: new Map(),
  itemsById: new Map(),
  itemsByTrack: new Map(),
});

/** No items, always the same list. */
export const NO_ITEMS: readonly TimelineItem[] = Object.freeze([]);

/**
 * Lists items by the track they are on.
 *
 * @param items - The items.
 * @param previous - The lists made before: one that holds the same items is kept.
 * @returns The items of each track that has some, in the order given.
 */
export const groupByTrack = (
  items: Iterable<TimelineItem>,
  previous: ReadonlyMap<string, readonly TimelineItem[]>,
): ReadonlyMap<string, readonly TimelineItem[]> => {
  const groups = new Map<string, TimelineItem[]>();
  for (const item of items) {
    const group = groups.get(item.trackId);
    if (group === undefined) groups.set(item.trackId, [item]);
    else group.push(item);
  }

  const grouped = new Map<string, readonly TimelineItem[]>();
  for (const [trackId, group] of groups) {
    const before = previous.get(trackId);
    grouped.set(
      trackId,
      before !== undefined && isSameList(before, group) ? before : Object.freeze(group),
    );
  }

  return grouped;
};

/**
 * Indexes records of one kind by id.
 *
 * @typeParam Kept - The records.
 * @param kind - What they are, for messages.
 * @param records - The records.
 * @param previous - Those indexed before.
 * @param isSame - Tells whether two records of the same id hold the same.
 * @param check - Tells what is wrong with a record that is new or changed.
 * @param diagnostics - Takes the problems found.
 * @returns The records by id; one that holds the same as before is the one from before.
 */
const indexRecords = <Kept extends TimelineTrack>(
  kind: "track" | "item",
  records: readonly Kept[],
  previous: ReadonlyMap<string, Kept>,
  isSame: (left: Kept, right: Kept) => boolean,
  check: (record: Kept) => readonly Diagnostic[],
  diagnostics: Diagnostic[],
): ReadonlyMap<string, Kept> => {
  const byId = new Map<string, Kept>();

  for (const record of records) {
    if (byId.has(record.id)) {
      diagnostics.push({
        code: DATA_CODES.DUPLICATE_ID,
        message: `Two ${kind}s have the id "${record.id}".`,
        severity: "error",
        [kind]: record.id,
      });
      continue;
    }

    const before = previous.get(record.id);
    if (before !== undefined && (before === record || isSame(before, record))) {
      byId.set(record.id, before);
      continue;
    }

    diagnostics.push(...check(record));
    byId.set(record.id, record);
  }

  return byId;
};

/**
 * Indexes the records of a timeline.
 *
 * @param previous - The content before.
 * @param tracks - The tracks, in order.
 * @param items - The items, in order.
 * @param checks - What each new or changed record must pass.
 * @returns The content: the previous one when the records hold the same.
 * @throws TimelineDataError when records are refused.
 */
export const createContent = (
  previous: Content,
  tracks: readonly TimelineTrack[],
  items: readonly TimelineItem[],
  { checkTrack, checkItem }: RecordChecks,
): Content => {
  const diagnostics: Diagnostic[] = [];

  const tracksById = indexRecords(
    "track",
    tracks,
    previous.tracksById,
    (left, right) => left.type === right.type && Object.is(left.data, right.data),
    checkTrack,
    diagnostics,
  );
  const itemsById = indexRecords(
    "item",
    items,
    previous.itemsById,
    (left, right) =>
      left.type === right.type &&
      left.trackId === right.trackId &&
      Object.is(left.data, right.data),
    checkItem,
    diagnostics,
  );

  for (const item of itemsById.values()) {
    if (tracksById.has(item.trackId)) continue;

    diagnostics.push({
      code: DATA_CODES.UNKNOWN_TRACK,
      message: `Item "${item.id}" is on track "${item.trackId}", which does not exist.`,
      severity: "error",
      item: item.id,
    });
  }

  if (diagnostics.length > 0) throw new TimelineDataError(diagnostics);

  const trackList = [...tracksById.values()];
  const itemList = [...itemsById.values()];
  const sameTracks = isSameList(previous.tracks, trackList);
  const sameItems = isSameList(previous.items, itemList);
  if (sameTracks && sameItems) return previous;

  return Object.freeze({
    tracks: sameTracks ? previous.tracks : Object.freeze(trackList),
    tracksById: sameTracks ? previous.tracksById : tracksById,
    items: sameItems ? previous.items : Object.freeze(itemList),
    itemsById: sameItems ? previous.itemsById : itemsById,
    itemsByTrack: sameItems ? previous.itemsByTrack : groupByTrack(itemList, previous.itemsByTrack),
  });
};
