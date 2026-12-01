import type { RecordChange } from "./changes.ts";
import type { Content, RecordChecks } from "./content.ts";
import { DATA_CODES, type Diagnostic, MUTATION_CODES } from "./diagnostics.ts";
import { TimelineMutationError, TimelineUsageError } from "./errors.ts";
import type { TemporalExtent, TimelineItem, TimelineTrack } from "./records.ts";
import type { TimeAdapter } from "./time-adapter.ts";
import type { ContentReader } from "./timeline-types.ts";
import { isSameShallow } from "./utils.ts";

/**
 * Changes to an item. Members left out keep their value.
 *
 * @typeParam Item - The items.
 */
export interface ItemChanges<Item extends TimelineItem = TimelineItem> {
  /** Id of the track it is on. */
  readonly trackId?: string;
  /** New payload. */
  readonly data?: Item["data"];
}

/**
 * The records of a timeline, as an update is changing them: its reads see every change made so far.
 *
 * @typeParam Track - Union of the track records.
 * @typeParam Item - Union of the item records.
 * @remarks Each change is checked as it is made, and one that is refused makes the whole update refused.
 */
export interface TimelineDraft<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
> extends ContentReader<Track, Item> {
  /**
   * @param item - An item to add, after the others.
   * @throws TimelineMutationError when its id is taken, its track does not exist, or it is invalid.
   */
  addItem(item: Item): void;
  /**
   * @param id - Item id.
   * @param changes - What to change of it.
   * @returns The item, changed.
   * @throws TimelineMutationError when it does not exist, or would be invalid.
   */
  updateItem(id: string, changes: ItemChanges<Item>): Item;
  /**
   * @param id - Item id.
   * @throws TimelineMutationError when it does not exist.
   */
  removeItem(id: string): void;
  /**
   * @param track - A track to add, after the others.
   * @throws TimelineMutationError when its id is taken, or it is invalid.
   */
  addTrack(track: Track): void;
  /**
   * @param id - Track id.
   * @param data - Its new payload.
   * @returns The track, changed.
   * @throws TimelineMutationError when it does not exist, or would be invalid.
   */
  updateTrack(id: string, data: Track["data"]): Track;
  /**
   * @param id - Track id.
   * @throws TimelineMutationError when it does not exist, or has items.
   */
  removeTrack(id: string): void;
  /**
   * Replaces every record, in the order given, recording what differs: to put back records as they were.
   *
   * @param records - The tracks and items.
   * @throws TimelineMutationError when they are invalid.
   */
  replaceRecords(records: {
    readonly tracks: readonly Track[];
    readonly items: readonly Item[];
  }): void;
}

/** What drafts are made with. */
export interface DraftConfig extends RecordChecks {
  readonly getExtent: (item: TimelineItem) => TemporalExtent;
  readonly getTimeAdapter: () => TimeAdapter;
}

/** A draft, and what was made of it. */
export interface DraftHandle {
  readonly draft: TimelineDraft;
  /** Every change made, in order. */
  readonly changes: readonly RecordChange[];
  /** Gives the records changed. */
  readonly finish: () => Pick<Content, "tracks" | "items">;
  /** Refuses any further change. */
  readonly close: () => void;
}

/**
 * Refuses an update.
 *
 * @param diagnostics - Why.
 * @throws TimelineMutationError always.
 */
export const refuse = (...diagnostics: readonly Diagnostic[]): never => {
  throw new TimelineMutationError(diagnostics);
};

/**
 * @param kind - What a record is.
 * @param id - Its id.
 * @returns The problem of a record that does not exist.
 */
const describeMissing = (kind: "track" | "item", id: string): Diagnostic => ({
  code: MUTATION_CODES.NOT_FOUND,
  message: `There is no ${kind} "${id}".`,
  severity: "error",
  [kind]: id,
});

/**
 * @param kind - What a record is.
 * @param id - Its id.
 * @returns The problem of a record whose id another has.
 */
const describeDuplicate = (kind: "track" | "item", id: string): Diagnostic => ({
  code: DATA_CODES.DUPLICATE_ID,
  message: `Two ${kind}s have the id "${id}".`,
  severity: "error",
  [kind]: id,
});

/**
 * Lists records in the order of the base, those added after them.
 *
 * @typeParam Kept - The records.
 * @param stored - Those of the base.
 * @param storedById - Those of the base, by id.
 * @param differing - What differs from the base.
 * @returns The records.
 */
const listAll = <Kept extends TimelineTrack>(
  stored: readonly Kept[],
  storedById: ReadonlyMap<string, Kept>,
  differing: ReadonlyMap<string, Kept | undefined>,
): readonly Kept[] => {
  if (differing.size === 0) return stored;

  const kept = stored.flatMap((record) => {
    const current = differing.has(record.id) ? differing.get(record.id) : record;

    return current === undefined ? [] : [current];
  });
  const added = [...differing].flatMap(([id, record]) =>
    record === undefined || storedById.has(id) ? [] : [record],
  );

  return [...kept, ...added];
};

/**
 * @typeParam Kept - The records.
 * @param records - Records.
 * @param ids - The order to put them in, if any.
 * @returns The records in that order, those it does not hold after the others.
 */
const sortBy = <Kept extends TimelineTrack>(
  records: readonly Kept[],
  ids: readonly string[] | undefined,
): readonly Kept[] => {
  if (ids === undefined) return records;

  const ranks = new Map(ids.map((id, rank) => [id, rank]));
  const getRank = ({ id }: Kept): number => ranks.get(id) ?? Infinity;

  return records.toSorted((left, right) => {
    const [first, second] = [getRank(left), getRank(right)];

    // Two that are not in the order stay as they are.
    return first === second ? 0 : first - second;
  });
};

/**
 * Creates a draft.
 *
 * @param base - The content it starts from, left as it is.
 * @param config - What records must pass, and how they are read.
 * @returns The draft. It costs what is changed, whatever the content holds, until it is finished.
 */
export const createDraft = (
  base: Content,
  { checkTrack, checkItem, getExtent, getTimeAdapter }: DraftConfig,
): DraftHandle => {
  const changes: RecordChange[] = [];
  // What differs from the base: a record changed or added, or `undefined` for one removed.
  const tracks = new Map<string, TimelineTrack | undefined>();
  const items = new Map<string, TimelineItem | undefined>();
  const trackItems = new Map<string, readonly TimelineItem[]>();
  let isOpen = true;
  // The order records were put in as a whole, which those added since come after.
  let order: { readonly tracks: readonly string[]; readonly items: readonly string[] } | undefined;

  const getTrack = (id: string): TimelineTrack | undefined =>
    tracks.has(id) ? tracks.get(id) : base.tracksById.get(id);
  const getItem = (id: string): TimelineItem | undefined =>
    items.has(id) ? items.get(id) : base.itemsById.get(id);

  const getTrackItems = (trackId: string): readonly TimelineItem[] => {
    const stored = base.itemsByTrack.get(trackId) ?? [];
    if (items.size === 0) return stored;

    const known = trackItems.get(trackId);
    if (known !== undefined) return known;

    const storedIds = new Set(stored.map(({ id }) => id));
    const kept = stored.flatMap(({ id }) => getItem(id) ?? []);
    const arrived = [...items].flatMap(([id, item]) =>
      item === undefined || storedIds.has(id) ? [] : [item],
    );
    const list = [...kept, ...arrived].filter((item) => item.trackId === trackId);
    trackItems.set(trackId, list);

    return list;
  };

  const record = (change: RecordChange): void => {
    if (!isOpen) throw new TimelineUsageError("A draft cannot be changed once its update ended.");

    changes.push(change);
    trackItems.clear();

    switch (change.op) {
      case "track.add":
      case "track.update":
        tracks.set(change.track.id, change.track);
        break;
      case "track.remove":
        tracks.set(change.track.id, undefined);
        break;
      case "item.add":
      case "item.update":
        items.set(change.item.id, change.item);
        break;
      case "item.remove":
        items.set(change.item.id, undefined);
        break;
    }
  };

  const assertItem = (item: TimelineItem): void => {
    const diagnostics = [...checkItem(item)];
    if (getTrack(item.trackId) === undefined) {
      diagnostics.push({
        code: DATA_CODES.UNKNOWN_TRACK,
        message: `Item "${item.id}" is on track "${item.trackId}", which does not exist.`,
        severity: "error",
        item: item.id,
      });
    }

    if (diagnostics.length > 0) refuse(...diagnostics);
  };
  const assertTrack = (track: TimelineTrack): void => {
    const diagnostics = checkTrack(track);
    if (diagnostics.length > 0) refuse(...diagnostics);
  };

  const draft: TimelineDraft = {
    getTracks: () => sortBy(listAll(base.tracks, base.tracksById, tracks), order?.tracks),
    getTrack,
    getItems: () => sortBy(listAll(base.items, base.itemsById, items), order?.items),
    getItem,
    getTrackItems,
    getExtent,
    getTimeAdapter,
    addItem: (item) => {
      if (getItem(item.id) !== undefined) refuse(describeDuplicate("item", item.id));

      assertItem(item);
      record({ op: "item.add", item: Object.freeze({ ...item }) });
    },
    updateItem: (id, changed) => {
      const previous = getItem(id) ?? refuse(describeMissing("item", id));
      const item = Object.freeze({ ...previous, ...changed });
      if (isSameShallow(previous, item)) return previous;

      assertItem(item);
      record({ op: "item.update", item, previous });

      return item;
    },
    removeItem: (id) => {
      record({ op: "item.remove", item: getItem(id) ?? refuse(describeMissing("item", id)) });
    },
    addTrack: (track) => {
      if (getTrack(track.id) !== undefined) refuse(describeDuplicate("track", track.id));

      assertTrack(track);
      record({ op: "track.add", track: Object.freeze({ ...track }) });
    },
    updateTrack: (id, data) => {
      const previous = getTrack(id) ?? refuse(describeMissing("track", id));
      const track = Object.freeze({ ...previous, data });
      if (isSameShallow(previous, track)) return previous;

      assertTrack(track);
      record({ op: "track.update", track, previous });

      return track;
    },
    removeTrack: (id) => {
      const track = getTrack(id) ?? refuse(describeMissing("track", id));
      if (getTrackItems(id).length > 0) {
        refuse({
          code: MUTATION_CODES.TRACK_NOT_EMPTY,
          message: `Track "${id}" has items.`,
          severity: "error",
          track: id,
        });
      }

      record({ op: "track.remove", track });
    },
    replaceRecords: (records) => {
      const nextTracks = new Set(records.tracks.map(({ id }) => id));
      const nextItems = new Set(records.items.map(({ id }) => id));

      // Items go before their tracks, and come after them.
      for (const { id } of draft.getItems()) if (!nextItems.has(id)) draft.removeItem(id);
      for (const track of records.tracks) {
        const current = getTrack(track.id);
        if (current === track) continue;

        if (current === undefined) draft.addTrack(track);
        else draft.updateTrack(track.id, track.data);
      }
      for (const item of records.items) {
        const current = getItem(item.id);
        if (current === item) continue;

        if (current === undefined) draft.addItem(item);
        else draft.updateItem(item.id, { trackId: item.trackId, data: item.data });
      }
      for (const { id } of draft.getTracks()) if (!nextTracks.has(id)) draft.removeTrack(id);

      order = { tracks: [...nextTracks], items: [...nextItems] };
    },
  };

  return {
    draft,
    changes,
    finish: () => ({ tracks: draft.getTracks(), items: draft.getItems() }),
    close: () => {
      isOpen = false;
    },
  };
};
