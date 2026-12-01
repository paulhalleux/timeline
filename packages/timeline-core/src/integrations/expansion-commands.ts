import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type ExpansionApi, expansionFeature } from "../features/expansion/expansion.ts";

const expansionCommands: readonly TimelineCommand<TimelineCore & ExpansionApi>[] = [
  {
    id: "tracks.expandAll",
    label: "Expand all",
    category: "View",
    execute: (timeline) => timeline.expandAll(),
  },
  {
    id: "tracks.collapseAll",
    label: "Collapse all",
    category: "View",
    execute: (timeline) => timeline.collapseAll(),
  },
];

/** Adds commands that expand and collapse tracks. */
export const expansionCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "expansionCommands",
  dependencies: [expansionFeature, commandsFeature],
  contributions: { commands: expansionCommands },
});
