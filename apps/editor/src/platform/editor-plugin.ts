import { createPlugin } from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";
import { subtitleEditorPlugin } from "@ptl/subtitle-editor-core";

import {
  editorWorkspace,
  historyTool,
  inspectorTool,
  metersTool,
  problemsTool,
  projectTool,
  timelineTool,
} from "./editor-definitions";
import {
  addCueAction,
  editorActions,
  editorShortcuts,
  togglePlaybackAction,
} from "./editor-shortcuts";
import { browserMediaImporter } from "./browser-media-importer";

/** Contributes the first editor workspace and Dock tools. */
export const editorPlugin = createPlugin({
  id: "editor.features",
  dependencies: [dockPlugin, subtitleEditorPlugin] as const,
  setup({ actions, dependencies, extensions, keymap }) {
    const dock = dependencies.get(dockPlugin);
    const subtitleEditor = dependencies.get(subtitleEditorPlugin);
    extensions.contribute(subtitleEditor.mediaImporters, browserMediaImporter);
    for (const action of editorActions) actions.register(action);
    for (const shortcut of editorShortcuts) keymap.register(shortcut);
    for (const tool of [
      projectTool,
      historyTool,
      inspectorTool,
      problemsTool,
      timelineTool,
      metersTool,
    ]) {
      extensions.contribute(dock.tools, tool);
    }
    extensions.contribute(dock.workspaces, editorWorkspace);
    return {
      expose: {
        tools: {
          project: projectTool,
          history: historyTool,
          inspector: inspectorTool,
          problems: problemsTool,
          timeline: timelineTool,
          meters: metersTool,
        },
        workspace: editorWorkspace,
        shortcuts: editorShortcuts,
        actions: {
          togglePlayback: togglePlaybackAction,
          addCue: addCueAction,
        },
        subtitleEditor,
      },
    };
  },
});
