import { createPlugin } from "@ptl/platform-core";
import { dockPlugin, createWorkspace } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";

import { SubtitleEditorWorkspace } from "@/components/workspaces/subtitle-editor-workspace";

/** Owns the primary player workspace and its React renderer. */
export const workspacePlugin = createPlugin({
  id: "editor.workspace",
  dependencies: [dockPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const workspace = createWorkspace({
      id: "editor.document",
      title: "Player",
    });
    extensions.contribute(dock.workspaces, workspace);
    extensions.contribute(dockReact.workspaceRenderers, {
      workspace,
      component: SubtitleEditorWorkspace,
    });
    return { expose: { workspace } };
  },
});
