import {
  defineTimelineFeature,
  type TimelineCore,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../core/index.ts";
import { editingFeature } from "../features/editing/editing.ts";
import type {
  EditGesture,
  EditingApi,
  EditingState,
  ItemOperationName,
} from "../features/editing/types.ts";
import { selectionFeature, type SelectionApi } from "../features/selection/selection.ts";
import {
  type ItemFlagSource,
  type ItemGestureSource,
  type ItemZone,
  viewFeature,
} from "../features/view/view.ts";

/** A timeline whose items are edited. */
type EditedTimeline = TimelineCore<TimelineTrack, TimelineItem, EditingState> &
  EditingApi &
  SelectionApi;

/** What grabbing each part of an item does. */
const OPERATIONS: Readonly<Record<ItemZone, ItemOperationName>> = {
  body: "move",
  start: "resizeStart",
  end: "resizeEnd",
};

/**
 * Starts what grabbing an item does.
 *
 * @param timeline - A timeline.
 * @param itemId - The item.
 * @param zone - The part grabbed: an end is resized; the body is moved, with what is selected with it.
 * @returns The edit.
 */
const beginEdit = (timeline: EditedTimeline, itemId: string, zone: ItemZone): EditGesture => {
  if (zone !== "body") return timeline.beginResize(itemId, zone);

  const { items } = timeline.getSelection();
  const others = items.includes(itemId) ? items.filter((id) => id !== itemId) : [];

  return timeline.beginMove([itemId, ...others]);
};

/** Edits items as they are grabbed. */
const editGestures: ItemGestureSource<EditedTimeline> = {
  canGrab: ({ id }, zone, timeline) => timeline.canEditItem(id, OPERATIONS[zone]),
  begin: ({ item, zone, time: from }, timeline) => {
    const gesture = beginEdit(timeline, item.id, zone);

    return {
      update: ({ time, trackId, free }) => gesture.update({ delta: time - from, trackId, free }),
      end: (options) => {
        gesture.end(options);
      },
      cancel: () => gesture.cancel(),
    };
  },
};

/** Tells the items being edited, and whether they could be so. */
const editFlags: ItemFlagSource<EditedTimeline> = {
  getFlags: (timeline) => {
    const preview = timeline.getFeatureState("editPreview");
    if (preview === null) return new Map();

    const flags = preview.diagnostics.length === 0 ? ["preview"] : ["preview", "refused"];
    const ids = new Set([...preview.origins.map(({ id }) => id), ...Object.keys(preview.items)]);

    return new Map([...ids].map((id) => [id, flags]));
  },
};

/** Lets items be edited where they are drawn, by pointers and keys. */
export const editingViewFeature: TimelineFeature = defineTimelineFeature({
  name: "editingView",
  dependencies: [editingFeature, selectionFeature, viewFeature],
  contributions: {
    itemGestures: { editing: editGestures },
    itemFlags: { editing: editFlags },
  },
});
