import {
  defineTimelineFeature,
  refuse,
  type TimelineDraft,
  type TimelineFeature,
  type TimelineItem,
} from "../core/index.ts";
import { editingFeature } from "../features/editing/editing.ts";
import type { ItemOperations } from "../features/editing/types.ts";
import {
  type IntervalData,
  intervalsFeature,
  type PointData,
  pointsFeature,
} from "../features/records/records.ts";

/** Codes of the edits of generic items refused. */
export const GENERIC_EDITING_CODES = {
  /** An interval would last no time. */
  EMPTY_INTERVAL: "EMPTY_INTERVAL",
  /** An interval would be split out of its time. */
  OUT_OF_INTERVAL: "OUT_OF_INTERVAL",
} as const;

type Interval = TimelineItem<"interval", IntervalData>;
type Point = TimelineItem<"point", PointData>;

/**
 * Changes when an interval is.
 *
 * @param draft - The records.
 * @param item - The interval.
 * @param changed - When it starts, and ends.
 * @throws TimelineMutationError when it would last no time.
 */
const setTimes = (
  draft: TimelineDraft,
  { id, data }: Interval,
  changed: Partial<Pick<IntervalData, "start" | "end">>,
): void => {
  const next = { ...data, ...changed };
  if (next.end !== undefined && next.end <= next.start) {
    refuse({
      code: GENERIC_EDITING_CODES.EMPTY_INTERVAL,
      message: `Item "${id}" would last no time.`,
      severity: "error",
      item: id,
    });
  }

  draft.updateItem(id, { data: next });
};

/** An open interval has no end to resize. */
const intervalOperations: ItemOperations<Interval> = {
  move: (draft, item, { trackId, start }) => {
    const { start: from, end } = item.data;

    draft.updateItem(item.id, {
      trackId,
      data: { ...item.data, start, end: end === undefined ? undefined : end + start - from },
    });
  },
  resizeStart: (draft, item, time) => setTimes(draft, item, { start: time }),
  resizeEnd: (draft, item, time) => setTimes(draft, item, { end: time }),
  split: (draft, item, time) => {
    const { start, end = Infinity } = item.data;
    if (time <= start || time >= end) {
      refuse({
        code: GENERIC_EDITING_CODES.OUT_OF_INTERVAL,
        message: `Item "${item.id}" is not split out of its time.`,
        severity: "error",
        item: item.id,
      });
    }

    const id = `${item.id}:${time}`;
    draft.updateItem(item.id, { data: { ...item.data, end: time } });
    draft.addItem({ ...item, id, data: { ...item.data, start: time } });

    return [item.id, id];
  },
  remove: (draft, { id }) => draft.removeItem(id),
};

const pointOperations: ItemOperations<Point> = {
  move: (draft, { id, data }, { trackId, start }) => {
    draft.updateItem(id, { trackId, data: { ...data, time: start } });
  },
  remove: (draft, { id }) => draft.removeItem(id),
};

/** Lets the generic items be edited. */
export const genericEditingFeature: TimelineFeature = defineTimelineFeature({
  name: "genericEditing",
  dependencies: [intervalsFeature, pointsFeature, editingFeature],
  itemTypeMembers: {
    interval: { operations: intervalOperations },
    point: { operations: pointOperations },
  },
});
