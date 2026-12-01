import { defineTimelineFeature, type TimelineCore, type TimelineFeature } from "../core/index.ts";
import { commandsFeature, type TimelineCommand } from "../features/commands/commands.ts";
import { type SelectionApi, selectionFeature } from "../features/selection/selection.ts";
import { type ViewportApi, viewportFeature } from "../features/viewport/viewport.ts";

type ViewedTimeline = TimelineCore & ViewportApi & SelectionApi;

/** How much a command zooms. */
const ZOOM = 1.25;

const viewportCommands: readonly TimelineCommand<ViewedTimeline>[] = [
  {
    id: "view.zoomIn",
    label: "Zoom in",
    category: "View",
    keys: ["+", "="],
    execute: (timeline) => timeline.zoomBy(1 / ZOOM),
  },
  {
    id: "view.zoomOut",
    label: "Zoom out",
    category: "View",
    keys: ["-"],
    execute: (timeline) => timeline.zoomBy(ZOOM),
  },
  {
    id: "view.fit",
    label: "Fit content",
    category: "View",
    keys: ["0"],
    execute: (timeline) => timeline.fitToContent(),
  },
  {
    id: "view.fitSelection",
    label: "Fit selection",
    category: "View",
    keys: ["F"],
    isEnabled: (timeline) => timeline.getSelection().items.length > 0,
    execute: (timeline) => timeline.zoomToItems(timeline.getSelection().items),
  },
  {
    id: "selection.clear",
    label: "Select nothing",
    category: "Select",
    keys: ["Escape"],
    isEnabled: (timeline) => {
      const { tracks, items, range } = timeline.getSelection();

      return tracks.length > 0 || items.length > 0 || range !== undefined;
    },
    execute: (timeline) => timeline.clearSelection(),
  },
];

/** Adds commands that zoom, fit, and select nothing. */
export const viewportCommandsFeature: TimelineFeature = defineTimelineFeature({
  name: "viewportCommands",
  dependencies: [viewportFeature, selectionFeature, commandsFeature],
  contributions: { commands: viewportCommands },
});
