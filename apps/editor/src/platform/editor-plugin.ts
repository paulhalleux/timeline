import { createPlugin } from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";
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
    extensions.contribute(subtitle.mediaImporters, browserMediaImporter);
    for (const tool of [historyTool, cueListTool, inspectorTool, problemsTool]) {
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
        },
        workspace: editorWorkspace,
        shortcuts: Object.values(subtitle.shortcuts),
        subtitle,
      },
    };
  },
});
