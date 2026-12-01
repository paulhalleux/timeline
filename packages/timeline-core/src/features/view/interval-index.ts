import type { PlacedItem } from "../layout/types.ts";

/** Finds the items of a track within a range. */
export interface IntervalIndex {
  /**
   * @param start - Start of the range.
   * @param end - End of the range.
   * @returns The items sharing some time with it, and the points within it, bounds included, in the
   * order they start.
   */
  readonly query: (start: number, end: number) => readonly PlacedItem[];
}

/**
 * Indexes the items of a track.
 *
 * @param items - The items.
 * @returns The index. A query costs O(log n), and what starts before the range back to the first item
 * that may reach it.
 */
export const createIntervalIndex = (items: readonly PlacedItem[]): IntervalIndex => {
  const sorted = items.toSorted((left, right) => left.start - right.start);
  // The latest end of each item and those before it.
  const reach: number[] = [];
  let latest = -Infinity;
  for (const { end } of sorted) {
    latest = Math.max(latest, end);
    reach.push(latest);
  }

  /**
   * @param end - A time.
   * @returns How many items start at it or before.
   */
  const countStarted = (end: number): number => {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((sorted[middle]?.start ?? Infinity) <= end) low = middle + 1;
      else high = middle;
    }

    return low;
  };

  return {
    query: (start, end) => {
      const found: PlacedItem[] = [];

      for (let index = countStarted(end) - 1; index >= 0; index -= 1) {
        if ((reach[index] ?? -Infinity) < start) break;

        const item = sorted[index];
        if (item === undefined) break;

        const isWithin =
          item.start === item.end ? item.start >= start : item.start < end && item.end > start;
        if (isWithin) found.push(item);
      }

      return found.toReversed();
    },
  };
};
