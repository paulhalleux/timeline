import type { TimelineItem, TimelineTrack } from "./records.ts";

/**
 * One change of the records of a timeline, as an update made it.
 *
 * @typeParam Track - Union of the track records.
 * @typeParam Item - Union of the item records.
 */
export type RecordChange<
  Track extends TimelineTrack = TimelineTrack,
  Item extends TimelineItem = TimelineItem,
> =
  | { readonly op: "track.add"; readonly track: Track }
  | { readonly op: "track.update"; readonly track: Track; readonly previous: Track }
  | { readonly op: "track.remove"; readonly track: Track }
  | { readonly op: "item.add"; readonly item: Item }
  | { readonly op: "item.update"; readonly item: Item; readonly previous: Item }
  | { readonly op: "item.remove"; readonly item: Item };

/**
 * Finds what changes leave of the items they concern.
 *
 * @param changes - The changes of an update, in order.
 * @returns The item each id was left with; `undefined` when it was removed.
 */
export const getChangedItems = (
  changes: readonly RecordChange[],
): ReadonlyMap<string, TimelineItem | undefined> => {
  const changed = new Map<string, TimelineItem | undefined>();

  for (const change of changes) {
    if (change.op === "item.remove") changed.set(change.item.id, undefined);
    else if (change.op === "item.add" || change.op === "item.update") {
      changed.set(change.item.id, change.item);
    }
  }

  return changed;
};
