import { createTool, createWorkspace } from "@ptl/dock-core";

import { addCueAction, togglePlaybackAction } from "./editor-shortcuts";

/** Project browser shown in the upper-left Dock placement. */
export const projectTool = createTool({
  id: "editor.project",
  title: "Project",
  defaultPlacement: "left-top",
  defaultPanelVisible: true,
  constraints: { minWidth: 220, preferredWidth: 280, maxWidth: 440 },
});

/** Edit history shown in the lower-left Dock placement. */
export const historyTool = createTool({
  id: "editor.history",
  title: "History",
  defaultPlacement: "left-bottom",
  constraints: { minWidth: 220, preferredWidth: 280, maxWidth: 440 },
});

/** Property inspector shown in the upper-right Dock placement. */
export const inspectorTool = createTool({
  id: "editor.inspector",
  title: "Inspector",
  defaultPlacement: "right-top",
  defaultPanelVisible: true,
  constraints: { minWidth: 240, preferredWidth: 320, maxWidth: 520 },
});

/** Validation and export problems shown in the lower-right placement. */
export const problemsTool = createTool({
  id: "editor.problems",
  title: "Problems",
  defaultPlacement: "right-bottom",
  constraints: { minWidth: 240, preferredWidth: 320, maxWidth: 520 },
});

/** Timeline editing surface shown below the central workspace. */
export const timelineTool = createTool({
  id: "editor.timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  defaultPanelVisible: true,
  allowedPlacements: ["left-bottom", "right-bottom", "bottom-left", "bottom-right"],
  headerActions: [togglePlaybackAction, addCueAction],
  constraints: {
    minHeight: 160,
    preferredHeight: 240,
    maxHeight: 520,
  },
});

/** Audio and playback meters shown beside the timeline. */
export const metersTool = createTool({
  id: "editor.meters",
  title: "Meters",
  defaultPlacement: "bottom-right",
  defaultPanelVisible: true,
  constraints: {
    minHeight: 160,
    preferredHeight: 240,
    maxHeight: 520,
  },
});

/** Primary document editing workspace. */
export const editorWorkspace = createWorkspace({
  id: "editor.document",
  title: "Editor",
});
