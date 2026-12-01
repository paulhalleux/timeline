import {
  defineTimelineFeature,
  type FeatureOptions,
  featureOptions,
  type ItemRule,
  type RecordSlots,
  type TimelineCore,
  type TimelineItem,
  type TimelineTrack,
  type TrackRule,
  visibilityFeature,
} from "@timeline/core";

/** State {@link searchFeature} keeps. */
export interface SearchState {
  /** What is searched; everything is shown without. */
  readonly search: string;
}

/** Options of {@link searchFeature}. */
export interface SearchOptions extends RecordSlots {
  /**
   * @param item - An item.
   * @returns What is searched in it.
   */
  getSearchText?(item: this["~item"]): string;
}

/** What searches are read from. */
type SearchTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  SearchState,
  FeatureOptions<typeof visibilityFeature> & { getSearchText?(item: TimelineItem): string }
>;

/**
 * @param timeline - A timeline.
 * @param item - An item.
 * @returns Whether it is what is searched.
 */
const isFound = (timeline: SearchTimeline, item: TimelineItem): boolean => {
  const text = timeline.getOption("getSearchText")?.(item) ?? item.id;

  return text.toLowerCase().includes(timeline.getFeatureState("search").toLowerCase());
};

/** Shows the items found. */
const foundItems: ItemRule<SearchTimeline> = {
  isVisible: (item, timeline) => isFound(timeline, item),
};

/** Shows the tracks with items found. */
const foundTracks: TrackRule<SearchTimeline> = {
  isVisible: ({ id }, timeline) =>
    timeline.getFeatureState("search") === "" ||
    timeline.getTrackItems(id).some((item) => isFound(timeline, item)),
};

/** Search: only what is found is shown. */
export const searchFeature = defineTimelineFeature({
  name: "search",
  dependencies: [visibilityFeature],
  options: featureOptions<SearchOptions>(),
  state: { search: { initial: (): SearchState["search"] => "", scope: "session" } },
  contributions: {
    itemRules: { search: foundItems },
    trackRules: { search: foundTracks },
  },
  createTimeline: (timeline) => ({
    setSearch: (text: string) => timeline.setState("search", text),
  }),
});
