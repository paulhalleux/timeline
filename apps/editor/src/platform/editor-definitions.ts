import { createTool, createWorkspace } from "@ptl/dock-core";

/** Project browser shown in the upper-left Dock placement. */
export const projectTool = createTool({
  id: "editor.project",
  title: "Project",
  defaultPlacement: "left-top",
  defaultPanelVisible: true,
  constraints: { minWidth: 180, preferredWidth: 240, maxWidth: 400 },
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

/** Editable cue list shown as an independent dock panel. */
export const cueListTool = createTool({
  id: "editor.cue-list",
  title: "Cue List",
  defaultPlacement: "right-top",
  defaultPanelVisible: true,
  allowedPlacements: ["left-top", "left-bottom", "right-top", "right-bottom"],
  constraints: { minWidth: 220, preferredWidth: 400, maxWidth: 720 },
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
