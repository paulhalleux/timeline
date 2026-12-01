import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { type ClipboardApi, clipboardFeature } from "../features/clipboard/clipboard.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type CursorApi, cursorFeature } from "../features/cursor/cursor.ts";
import { type SelectionApi, selectionFeature } from "../features/selection/selection.ts";

type CopiedTimeline = TimelineCore & ClipboardApi & SelectionApi & CursorApi;

/**
 * @param timeline - A timeline.
 * @returns Whether items are selected.
 */
const hasSelection = (timeline: CopiedTimeline): boolean =>
  timeline.getSelection().items.length > 0;

const clipboardCommands: readonly TimelineCommand<CopiedTimeline>[] = [
  {
    id: "clipboard.copy",
    label: "Copy",
    category: "Edit",
    keys: ["Mod+C"],
    isEnabled: hasSelection,
    execute: (timeline) => {
      timeline.copyItems(timeline.getSelection().items);
    },
  },
  {
    id: "clipboard.cut",
    label: "Cut",
    category: "Edit",
    keys: ["Mod+X"],
    isEnabled: hasSelection,
    execute: (timeline) => {
      timeline.cutItems(timeline.getSelection().items);
    },
  },
  {
    id: "clipboard.paste",
    label: "Paste at cursor",
    category: "Edit",
    keys: ["Mod+V"],
    isEnabled: (timeline) => timeline.canPaste(),
    execute: (timeline) => {
      const time = timeline.getCursor();
      const result = timeline.paste(time === null ? {} : { time });
      if (result.ok) timeline.setSelection({ items: result.value });
    },
  },
  {
    id: "clipboard.duplicate",
    label: "Duplicate",
    category: "Edit",
    keys: ["Mod+D"],
    isEnabled: hasSelection,
    execute: (timeline) => {
      const result = timeline.duplicateItems(timeline.getSelection().items);
      if (result.ok) timeline.setSelection({ items: result.value });
    },
  },
];

/** Adds commands that copy, cut, paste and duplicate what is selected. */
export const clipboardCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "clipboardCommands",
  dependencies: [clipboardFeature, selectionFeature, cursorFeature, commandsFeature],
  contributions: { commands: clipboardCommands },
});
