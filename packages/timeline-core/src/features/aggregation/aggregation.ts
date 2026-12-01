import {
  type AnyRecords,
  defineModel,
  defineTimelineFeature,
  type DefinitionOptions,
  featureOptions,
  featureType,
  isSameList,
  isSameValue,
  itemType,
  type Model,
  type Resolve,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import {
  type ContentOptions,
  getContentModel,
  filterOpenItems,
  getItemExtent,
  getOpenEnds,
} from "../content/content.ts";
import { layoutFeature } from "../layout/layout.ts";
import type { LayoutItemDefinition } from "../layout/types.ts";
import {
  getRuledItems,
  getStandInTracks,
  type ItemProjection,
  visibilityFeature,
  type VisibilityOptions,
} from "../visibility/visibility.ts";
import {
  densityAggregation,
  extentAggregation,
  hiddenAggregation,
  overlayAggregation,
  unionAggregation,
} from "./strategies.ts";
import type {
  AggregateData,
  AggregationOptions,
  AggregationPolicy,
  AggregationStrategy,
  AggregationTrackDefinition,
  HiddenItem,
} from "./types.ts";

/** Members {@link aggregationFeature} adds to a timeline. */
export interface AggregationApi {
  /**
   * @param itemId - Item id.
   * @returns Whether the item is shown in place of hidden ones.
   */
  isAggregate(itemId: string): boolean;
}

/** What summaries are read from. */
type AggregationTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  object,
  ContentOptions &
    VisibilityOptions &
    Resolve<AggregationOptions, AnyRecords> &
    DefinitionOptions<AggregationTrackDefinition>
>;

const DEFAULT_POLICY: AggregationPolicy = Object.freeze({ mode: "union" });

/** What is kept of the summary of a track until the next one. */
interface Summary {
  /** What it was made from. */
  readonly lists: readonly (readonly TimelineItem[])[];
  /** Those of its items that are open. */
  readonly openItems: readonly TimelineItem[];
  /** The track, and where its open items end. */
  readonly sources: readonly unknown[];
  readonly policy: AggregationPolicy;
  readonly strategy: AggregationStrategy | undefined;
  readonly items: readonly TimelineItem[];
}

const NO_ITEMS: readonly TimelineItem[] = Object.freeze([]);

/**
 * Summarizes what is hidden in a track, reusing its last summary when nothing it was made from changed.
 *
 * @param timeline - The timeline.
 * @param track - The track.
 * @param hidden - The tracks hidden in it.
 * @param previous - Its last summary.
 * @returns The summary.
 */
const summarize = (
  timeline: AggregationTimeline,
  track: TimelineTrack,
  hidden: readonly string[],
  previous: Summary | undefined,
): Summary => {
  const policy =
    timeline.getOption("getTrackAggregation")?.(track) ??
    timeline.getOption("trackTypes")[track.type]?.aggregation ??
    timeline.getOption("defaultAggregation") ??
    DEFAULT_POLICY;
  const strategies = timeline.getOption("aggregationStrategies") ?? {};
  const strategy = strategies[policy.mode === "custom" ? policy.strategy : policy.mode];

  const ruled = getRuledItems(timeline);
  const lists = hidden.map((id) => ruled.get(id) ?? NO_ITEMS);
  const isSameLists = previous !== undefined && isSameList(previous.lists, lists);
  const openItems = isSameLists ? previous.openItems : filterOpenItems(timeline, lists.flat());
  const sources = [track, ...getOpenEnds(timeline, openItems)];

  if (
    isSameLists &&
    previous.strategy === strategy &&
    isSameValue(previous.policy, policy) &&
    isSameList(previous.sources, sources)
  ) {
    return previous;
  }

  const items = lists
    .flat()
    .map((item): HiddenItem => ({ item, extent: getItemExtent(timeline, item) }));
  const summary =
    items.length === 0 ? NO_ITEMS : (strategy?.aggregate({ track, items, policy }) ?? NO_ITEMS);

  return { lists, openItems, sources, policy, strategy, items: summary };
};

/** Reads the summary of each track that stands in for hidden ones. */
const getSummaries: Model<AggregationTimeline, ReadonlyMap<string, Summary>> = defineModel(
  (timeline: AggregationTimeline, previous: ReadonlyMap<string, Summary> | undefined) => {
    const { tracksById } = getContentModel(timeline);
    const summaries = new Map<string, Summary>();

    for (const [trackId, hidden] of getStandInTracks(timeline)) {
      const track = tracksById.get(trackId);
      if (track === undefined) continue;

      summaries.set(trackId, summarize(timeline, track, hidden, previous?.get(trackId)));
    }

    return summaries;
  },
);

/** Reads every summary, as items. */
const getSummaryItems = defineModel(
  (timeline: AggregationTimeline) =>
    [...getSummaries(timeline).values()].flatMap(({ items }) => items),
  { isEqual: isSameList },
);

/** Shows summaries on the tracks standing in for hidden ones. */
const summaryProjection: ItemProjection<AggregationTimeline> = { getItems: getSummaryItems };

/**
 * Aggregation: what is hidden in a track is summarized on it.
 *
 * @remarks It knows neither what hides tracks nor what stands in for them: collapsed tracks are summarized,
 * and so are those of any feature that hides tracks. Summaries are drawn below the track's own items,
 * take no lane, and are not selected; `aggregate` items tell what they stand for in `data.source`. It
 * knows no way of summarizing: strategies are contributed, the built-in ones by
 * {@link standardAggregationsFeature}.
 */
export const aggregationFeature: TimelineFeature<{
  readonly options: AggregationOptions;
  readonly api: AggregationApi;
  readonly item: TimelineItem<"aggregate", AggregateData>;
  readonly trackDefinition: AggregationTrackDefinition;
}> = defineTimelineFeature({
  name: "aggregation",
  dependencies: [visibilityFeature, layoutFeature],
  options: featureOptions<AggregationOptions>(),
  trackDefinition: featureType<AggregationTrackDefinition>(),
  itemTypes: {
    aggregate: itemType<AggregateData, LayoutItemDefinition>({
      getExtent: ({ data }) => ({ kind: "interval", start: data.start, end: data.end }),
      getLayout: () => ({ role: "background" }),
    }),
  },
  contributions: { itemProjections: { aggregation: summaryProjection } },
  createTimeline: (timeline): AggregationApi => ({
    isAggregate: (itemId) => getSummaryItems(timeline).some(({ id }) => id === itemId),
  }),
});

/** Contributes the built-in strategies: hidden, extent, union, overlay, and density. */
export const standardAggregationsFeature: TimelineFeature = defineTimelineFeature({
  name: "standardAggregations",
  dependencies: [aggregationFeature],
  contributions: {
    aggregationStrategies: {
      hidden: hiddenAggregation,
      extent: extentAggregation,
      union: unionAggregation,
      overlay: overlayAggregation,
      density: densityAggregation,
    },
  },
});
