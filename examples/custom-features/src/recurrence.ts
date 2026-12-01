import {
  type ContentOptions,
  contentFeature,
  defineTimelineFeature,
  featureOptions,
  type ItemSource,
  itemType,
  type TimelineCore,
  type TimelineItem,
  type TimelineTrack,
  type TimeRange,
  viewportFeature,
  type ViewportState,
} from "@timeline/core";

/** Payload of something that repeats. */
export interface RecurringData {
  readonly start: number;
  readonly duration: number;
  /** How long after the start of one the next starts. */
  readonly every: number;
}

/** Options of {@link recurrenceFeature}. */
export interface RecurrenceOptions {
  /** Most occurrences computed of one item; 100 by default. */
  readonly maxOccurrences?: number;
}

/** What occurrences are computed from. */
type RecurrenceTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  ViewportState,
  ContentOptions & RecurrenceOptions
>;

/**
 * @param item - An item.
 * @returns Whether it repeats.
 */
const isRecurring = (item: TimelineItem): item is TimelineItem<"recurring", RecurringData> =>
  item.type === "recurring";

/**
 * @param item - Something that repeats.
 * @param range - A range.
 * @param max - Most occurrences to give.
 * @returns Its occurrences in the range, without the first one, which is the item itself.
 */
const getOccurrences = (
  item: TimelineItem<"recurring", RecurringData>,
  range: TimeRange,
  max: number,
): readonly TimelineItem[] => {
  const { start, duration, every } = item.data;
  const occurrences: TimelineItem[] = [];
  const first = Math.max(1, Math.ceil((range.start - duration - start) / every));

  for (let index = first; start + index * every < range.end; index += 1) {
    if (occurrences.length === max) break;

    occurrences.push({
      id: `${item.id}:${index}`,
      type: "recurring",
      trackId: item.trackId,
      data: { start: start + index * every, duration, every },
    });
  }

  return occurrences;
};

/** The occurrences in the range shown: bounded, however long things repeat. */
const occurrenceSource: ItemSource<RecurrenceTimeline> = {
  getItems: (timeline) => {
    const range = timeline.getFeatureState("range");
    const max = timeline.getOption("maxOccurrences") ?? 100;

    return timeline
      .getItems()
      .filter(isRecurring)
      .flatMap((item) => getOccurrences(item, range, max));
  },
};

/** Items that repeat, presented as many times as they do in the range shown. */
export const recurrenceFeature = defineTimelineFeature({
  name: "recurrence",
  dependencies: [contentFeature, viewportFeature],
  options: featureOptions<RecurrenceOptions>(),
  itemTypes: {
    recurring: itemType<RecurringData>({
      getExtent: ({ data }) => ({
        kind: "interval",
        start: data.start,
        end: data.start + data.duration,
      }),
    }),
  },
  contributions: { itemSources: { recurrence: occurrenceSource } },
});
