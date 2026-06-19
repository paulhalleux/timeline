import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { subtitlePlugin } from "@subtitle/platform";

import {
  cueListTool,
  editorWorkspace,
  historyTool,
  inspectorTool,
  problemsTool,
  projectTool,
} from "./editor-definitions";
import { browserMediaImporter } from "./browser-media-importer";

/** Contributes the first editor workspace and Dock tools. */
export const editorPlugin = createPlugin({
  id: "editor.features",
  dependencies: [dockPlugin, subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const subtitle = dependencies.get(subtitlePlugin);
    const timelineTool = createTool({
      id: "editor.timeline",
      title: "Timeline",
      defaultPlacement: "bottom-left",
      defaultPanelVisible: true,
      allowedPlacements: ["left-bottom", "right-bottom", "bottom-left", "bottom-right"],
      headerActions: [subtitle.actions.togglePlayback, subtitle.actions.addCue],
      constraints: {
        minHeight: 110,
        preferredHeight: 170,
        maxHeight: 360,
      },
    });
    extensions.contribute(subtitle.mediaImporters, browserMediaImporter);
    for (const tool of [
      projectTool,
      historyTool,
      cueListTool,
      inspectorTool,
      problemsTool,
      timelineTool,
    ]) {
      extensions.contribute(dock.tools, tool);
    }
    extensions.contribute(dock.workspaces, editorWorkspace);
    return {
      expose: {
        tools: {
          project: projectTool,
          history: historyTool,
          cueList: cueListTool,
          inspector: inspectorTool,
          problems: problemsTool,
          timeline: timelineTool,
        },
        workspace: editorWorkspace,
        shortcuts: Object.values(subtitle.shortcuts),
        actions: {
          togglePlayback: subtitle.actions.togglePlayback,
          addCue: subtitle.actions.addCue,
        },
        subtitle,
      },
    };
  },
});
