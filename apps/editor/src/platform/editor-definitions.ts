import { createTool, createWorkspace } from "@ptl/dock-core";

/** Cue navigator shown in the upper-left Dock placement. */
export const cueListTool = createTool({
  id: "editor.cue-list",
  title: "Cues",
  defaultPlacement: "left-top",
  defaultPanelVisible: true,
  allowedPlacements: ["left-top", "left-bottom", "right-top", "right-bottom"],
  constraints: { minWidth: 220, preferredWidth: 290, maxWidth: 460 },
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

/** Primary document editing workspace. */
export const editorWorkspace = createWorkspace({
  id: "editor.document",
  title: "Player",
});
