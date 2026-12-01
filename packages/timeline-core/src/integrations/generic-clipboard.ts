import {
  defineTimelineFeature,
  type TimelineDraft,
  type TimelineFeature,
  type TimelineItem,
} from "../core/index.ts";
import { clipboardFeature, type CopyTarget } from "../features/clipboard/clipboard.ts";
import {
  type IntervalData,
  intervalsFeature,
  type PointData,
  pointsFeature,
} from "../features/records/records.ts";

/**
 * Adds a copy of an interval. One in progress has no end to move.
 *
 * @param draft - The records.
 * @param item - The interval.
 * @param target - Where its copy goes.
 */
const copyInterval = (
  draft: TimelineDraft,
  item: TimelineItem<"interval", IntervalData>,
  { id, trackId, start }: CopyTarget,
): void => {
  const { start: from, end } = item.data;

  draft.addItem({
    ...item,
    id,
    trackId,
    data: { ...item.data, start, end: end === undefined ? undefined : end + start - from },
  });
};

/**
 * Adds a copy of a point.
 *
 * @param draft - The records.
 * @param item - The point.
 * @param target - Where its copy goes.
 */
const copyPoint = (
  draft: TimelineDraft,
  item: TimelineItem<"point", PointData>,
  { id, trackId, start }: CopyTarget,
): void => draft.addItem({ ...item, id, trackId, data: { ...item.data, time: start } });

/** Lets the generic items be copied. */
export const genericClipboardFeature: TimelineFeature = defineTimelineFeature({
  name: "genericClipboard",
  dependencies: [intervalsFeature, pointsFeature, clipboardFeature],
  itemTypeMembers: {
    interval: { copyItem: copyInterval },
    point: { copyItem: copyPoint },
  },
});
