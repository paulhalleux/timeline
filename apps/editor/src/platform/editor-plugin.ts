import { createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { subtitlePlugin } from "@subtitle/platform";

import {
  cueListTool,
  editorWorkspace,
  historyTool,
  inspectorTool,
  problemsTool,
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
        minHeight: 170,
        preferredHeight: 250,
        maxHeight: 480,
      },
    });
    extensions.contribute(subtitle.mediaImporters, browserMediaImporter);
    for (const tool of [historyTool, cueListTool, inspectorTool, problemsTool, timelineTool]) {
      extensions.contribute(dock.tools, tool);
    }
    extensions.contribute(dock.workspaces, editorWorkspace);
    return {
      expose: {
        tools: {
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
