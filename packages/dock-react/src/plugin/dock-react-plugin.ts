import { createExtensionPoint, createPlugin } from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";

import type { ReactToolRenderer, ReactWorkspaceRenderer } from "./renderer-types";

/** React renderer contributions for Dock tools. */
export const toolRenderers = createExtensionPoint<ReactToolRenderer<any>>({
  id: "dock.react.tool-renderers",
  key: (renderer) => renderer.tool.id,
});

/** React renderer contributions for central workspaces. */
export const workspaceRenderers = createExtensionPoint<ReactWorkspaceRenderer<any>>({
  id: "dock.react.workspace-renderers",
  key: (renderer) => renderer.workspace.id,
});

/** React adapter plugin layered on the framework-neutral Dock plugin. */
export const dockReactPlugin = createPlugin({
  id: "platform.dock.react",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    extensions.register(toolRenderers);
    extensions.register(workspaceRenderers);
    return {
      expose: {
        dock: dependencies.get(dockPlugin),
        toolRenderers,
        workspaceRenderers,
      },
    };
  },
});
