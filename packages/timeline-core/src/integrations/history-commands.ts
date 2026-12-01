import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type HistoryApi, historyFeature } from "../features/history/history.ts";

const historyCommands: readonly TimelineCommand<TimelineCore & HistoryApi>[] = [
  {
    id: "history.undo",
    label: "Undo",
    category: "Edit",
    keys: ["Mod+Z"],
    isEnabled: (timeline) => timeline.canUndo(),
    execute: (timeline) => {
      timeline.undo();
    },
  },
  {
    id: "history.redo",
    label: "Redo",
    category: "Edit",
    keys: ["Mod+Shift+Z", "Mod+Y"],
    isEnabled: (timeline) => timeline.canRedo(),
    execute: (timeline) => {
      timeline.redo();
    },
  },
];

/** Adds commands that undo, and do again. */
export const historyCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "historyCommands",
  dependencies: [historyFeature, commandsFeature],
  contributions: { commands: historyCommands },
});
