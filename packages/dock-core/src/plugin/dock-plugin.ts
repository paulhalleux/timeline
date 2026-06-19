import { createExtensionPoint, createPlugin, type ExtensionPoint } from "@ptl/platform-core";

import type { DockRuntime } from "../runtime/dock-runtime";
import { createToolRuntime } from "../tools/create-tool-runtime";
import type { ToolDefinition } from "../tools/tool-definition";
import { createWorkspaceRuntime } from "../workspaces/create-workspace-runtime";
import type { AnyWorkspaceDefinition } from "../workspaces/workspace-definition";

/** Typed extension point for singleton side and bottom dock tools. */
export const dockTools = createExtensionPoint<ToolDefinition>({
  id: "dock.tools",
  key: (tool) => tool.id,
  duplicates: "error",
  order: (tool) => tool.toolbarOrder,
});

/** Typed extension point for central workspace content. */
export const dockWorkspaces = createExtensionPoint<AnyWorkspaceDefinition>({
  id: "dock.workspaces",
  key: (workspace) => workspace.id,
  duplicates: "error",
  order: (workspace) => workspace.defaultOrder,
});

/** Public API exposed by the built-in Dock plugin. */
export interface DockPluginApi {
  readonly tools: ExtensionPoint<ToolDefinition>;
  readonly workspaces: ExtensionPoint<AnyWorkspaceDefinition>;
  readonly runtime: DockRuntime;
}

/**
 * Built-in platform plugin owning Dock contribution contracts and runtime.
 *
 * Applications install this foundational plugin explicitly, and feature
 * plugins declare it as a typed dependency before contributing tools or
 * workspaces.
 */
export const dockPlugin = createPlugin({
  id: "platform.dock",
  setup({ extensions, owner }) {
    extensions.register(dockTools);
    extensions.register(dockWorkspaces);

    const workspaceDefinitions = extensions.select(dockWorkspaces);
    const workspaceRuntime = createWorkspaceRuntime(workspaceDefinitions, owner);
    owner.add(workspaceRuntime);
    const toolDefinitions = extensions.select(dockTools);
    const toolRuntime = createToolRuntime(toolDefinitions, workspaceRuntime.service.layout, owner);
    owner.add(toolRuntime);
    const runtime: DockRuntime = Object.freeze({
      toolDefinitions,
      workspaceDefinitions,
      tools: toolRuntime.service,
      workspaces: workspaceRuntime.service,
    });

    return {
      expose: {
        tools: dockTools,
        workspaces: dockWorkspaces,
        runtime,
      },
    };
  },
});
