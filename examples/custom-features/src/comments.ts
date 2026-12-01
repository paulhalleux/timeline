import {
  type ContentChange,
  defineTimelineFeature,
  markersFeature,
  type MarkerSource,
  type TimelineCore,
  type TimelineItem,
  type TimelineTrack,
} from "@timeline/core";

/** A comment on an item. */
export interface Comment {
  readonly id: string;
  readonly itemId: string;
  readonly time: number;
  readonly text: string;
}

/** State {@link commentsFeature} keeps. */
export interface CommentsState {
  readonly comments: readonly Comment[];
}

/** A marker at each comment. */
const commentSource: MarkerSource<TimelineCore<TimelineTrack, TimelineItem, CommentsState>> = {
  getMarkers: (timeline) =>
    timeline.getFeatureState("comments").map(({ id, itemId, time, text }) => ({
      id: `comment:${id}`,
      time,
      label: text,
      trackId: timeline.getItem(itemId)?.trackId,
    })),
};

/**
 * @param comments - The comments.
 * @param change - A change of content.
 * @returns Those of items that still exist.
 */
const forgetRemoved = (
  comments: readonly Comment[],
  { current }: ContentChange,
): readonly Comment[] => {
  const kept = comments.filter(({ itemId }) => current.itemsById.has(itemId));

  return kept.length === comments.length ? comments : kept;
};

/** Comments on items: gone with their item, shown as markers. */
export const commentsFeature = defineTimelineFeature({
  name: "comments",
  dependencies: [markersFeature],
  state: {
    comments: {
      initial: (): CommentsState["comments"] => [],
      scope: "view",
      check: (comments) =>
        comments.some(({ text }) => text.trim() === "") ? "A comment is empty." : undefined,
      reconcile: forgetRemoved,
    },
  },
  contributions: { markerSources: { comments: commentSource } },
  createTimeline: (timeline) => ({
    addComment: (comment: Comment): void => {
      timeline.setState("comments", (comments) => [...comments, comment]);
    },
  }),
});
