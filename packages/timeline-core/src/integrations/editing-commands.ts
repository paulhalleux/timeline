import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type CursorApi, cursorFeature } from "../features/cursor/cursor.ts";
import { editingFeature } from "../features/editing/editing.ts";
import type { EditingApi } from "../features/editing/types.ts";
import { type SelectionApi, selectionFeature } from "../features/selection/selection.ts";

type EditedTimeline = TimelineCore & EditingApi & SelectionApi & CursorApi;

/**
 * Finds what is split at the cursor: what is selected there, or everything there when nothing is.
 *
 * @param timeline - A timeline.
 * @returns The items that can be.
 */
const findSplit = (timeline: EditedTimeline): readonly string[] => {
  const time = timeline.getCursor();
  if (time === null) return [];

  const { items: selected } = timeline.getSelection();

  return timeline
    .getItems()
    .filter((item) => {
      const extent = timeline.getExtent(item);
      const isThere = extent.kind === "interval" && time > extent.start && time < extent.end;

      return (
        isThere &&
        (selected.length === 0 || selected.includes(item.id)) &&
        timeline.canEditItem(item.id, "split")
      );
    })
    .map(({ id }) => id);
};

const editingCommands: readonly TimelineCommand<EditedTimeline>[] = [
  {
    id: "edit.delete",
    label: "Delete",
    category: "Edit",
    keys: ["Delete", "Backspace"],
    isEnabled: (timeline) => {
      const { items } = timeline.getSelection();

      return items.length > 0 && items.every((id) => timeline.canEditItem(id, "remove"));
    },
    execute: (timeline) => {
      timeline.removeItems(timeline.getSelection().items);
    },
  },
  {
    id: "edit.split",
    label: "Split at cursor",
    category: "Edit",
    keys: ["S"],
    isEnabled: (timeline) => findSplit(timeline).length > 0,
    execute: (timeline) => {
      const time = timeline.getCursor();
      if (time === null) return;

      timeline.batch(() => {
        for (const id of findSplit(timeline)) timeline.splitItem(id, time);
      });
    },
  },
];

/** Adds commands that delete what is selected, and split items at the cursor. */
export const editingCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "editingCommands",
  dependencies: [editingFeature, selectionFeature, cursorFeature, commandsFeature],
  contributions: { commands: editingCommands },
});
