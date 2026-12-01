import { coverExtents, type TimelineItem } from "../../core/index.ts";
import type {
  AggregateData,
  AggregateInput,
  AggregationPolicy,
  AggregationStrategy,
  HiddenItem,
} from "./types.ts";

/** The policy of a mode. */
type PolicyOf<Mode extends AggregationPolicy["mode"]> = Extract<
  AggregationPolicy,
  { readonly mode: Mode }
>;

/**
 * Creates an item standing for others.
 *
 * @param input - What is summarized.
 * @param key - What tells it from the others of its track.
 * @param items - The items it stands for.
 * @param data - The rest of its payload.
 * @returns The item.
 */
export const createAggregate = (
  { track }: Pick<AggregateInput, "track">,
  key: string,
  items: readonly HiddenItem[],
  data: Omit<AggregateData, "source">,
): TimelineItem<"aggregate", AggregateData> => ({
  id: `${track.id}:${data.mode}:${key}`,
  type: "aggregate",
  trackId: track.id,
  data: {
    ...data,
    source: {
      tracks: [...new Set(items.map(({ item }) => item.trackId))],
      items: items.map(({ item }) => item.id),
    },
  },
});

/** Shows nothing. */
export const hiddenAggregation: AggregationStrategy = { aggregate: () => [] };

/** From the start of the first item to the end of the last. */
export const extentAggregation: AggregationStrategy = {
  aggregate: (input) => {
    const extent = coverExtents(input.items.map(({ extent: covered }) => covered));

    return extent === undefined
      ? []
      : [createAggregate(input, "all", input.items, { mode: "extent", ...extent })];
  },
};

/** What items occupy. Points, which occupy nothing, are left out. */
export const unionAggregation: AggregationStrategy<PolicyOf<"union">> = {
  aggregate: (input) => {
    const gap = Math.max(0, input.policy.gap ?? 0);
    const sorted = input.items
      .filter(({ extent }) => extent.kind !== "point")
      .toSorted((left, right) => left.extent.start - right.extent.start);
    const groups: { start: number; end: number; readonly items: HiddenItem[] }[] = [];

    for (const hidden of sorted) {
      const { start, end } = hidden.extent;
      const last = groups.at(-1);

      if (last === undefined || start - last.end > gap) {
        groups.push({ start, end, items: [hidden] });
      } else {
        last.end = Math.max(last.end, end);
        last.items.push(hidden);
      }
    }

    // Named by its first item, so that it stays the same one while it grows.
    return groups.map(({ start, end, items }) =>
      createAggregate(input, items[0]?.item.id ?? "", items, { mode: "union", start, end }),
    );
  },
};

/** Each item, on the track shown. */
export const overlayAggregation: AggregationStrategy = {
  aggregate: ({ track, items }) =>
    items.map(({ item }) => ({
      ...item,
      id: `${track.id}:overlay:${item.id}`,
      trackId: track.id,
    })),
};

const DEFAULT_BINS = 64;

/** How many items there are in parts of the same length. */
export const densityAggregation: AggregationStrategy<PolicyOf<"density">> = {
  aggregate: (input) => {
    const extent = coverExtents(input.items.map(({ extent: covered }) => covered));
    if (extent === undefined || extent.end <= extent.start) return [];

    const count = Math.max(1, Math.floor(input.policy.bins ?? DEFAULT_BINS));
    const length = (extent.end - extent.start) / count;
    const levels = Array.from({ length: count }, () => 0);
    const getBin = (time: number): number =>
      Math.min(count - 1, Math.max(0, Math.floor((time - extent.start) / length)));

    for (const { extent: covered } of input.items) {
      const first = getBin(covered.start);
      // Half-open: an item ending where a part starts is not in it.
      const end = Math.ceil((covered.end - extent.start) / length) - 1;
      const last = Math.min(count - 1, Math.max(first, end));

      for (let bin = first; bin <= last; bin += 1) levels[bin] = (levels[bin] ?? 0) + 1;
    }

    return [createAggregate(input, "all", input.items, { mode: "density", ...extent, levels })];
  },
};
