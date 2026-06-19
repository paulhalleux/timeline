import { createExtensionPoint, createPlugin, type ExtensionPoint } from "@ptl/platform-core";
import type { ContextKey } from "@ptl/platform-core";

import { createDockFocusRuntime } from "../focus/create-dock-focus-runtime";
import {
  activeToolId,
  activeWorkspaceId,
  focusedToolId,
  focusedWorkspaceId,
} from "../focus/dock-focus-context";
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
  readonly contextKeys: {
    readonly activeToolId: ContextKey<string | undefined>;
    readonly focusedToolId: ContextKey<string | undefined>;
    readonly activeWorkspaceId: ContextKey<string | undefined>;
    readonly focusedWorkspaceId: ContextKey<string | undefined>;
  };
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
  setup({ context, extensions, owner }) {
    extensions.register(dockTools);
    extensions.register(dockWorkspaces);

    const workspaceDefinitions = extensions.select(dockWorkspaces);
    const workspaceRuntime = createWorkspaceRuntime(workspaceDefinitions, owner);
    owner.add(workspaceRuntime);
    const toolDefinitions = extensions.select(dockTools);
    const toolRuntime = createToolRuntime(toolDefinitions, workspaceRuntime.service.layout, owner);
    owner.add(toolRuntime);
    const focusRuntime = createDockFocusRuntime(
      toolDefinitions,
      toolRuntime.service,
      workspaceRuntime.service,
      owner,
    );
    owner.add(focusRuntime);

    context.bind({
      key: activeToolId,
      store: toolRuntime.service.tools,
      select: (tools) => tools.find((tool) => tool.active)?.toolId,
    });
    context.bind({
      key: focusedToolId,
      store: toolRuntime.service.tools,
      select: (tools) => tools.find((tool) => tool.focused)?.toolId,
    });
    context.bind({
      key: activeWorkspaceId,
      store: workspaceRuntime.service.instances,
      select: (instances) => instances.find((instance) => instance.active)?.workspaceId,
    });
    context.bind({
      key: focusedWorkspaceId,
      store: workspaceRuntime.service.instances,
      select: (instances) => instances.find((instance) => instance.focused)?.workspaceId,
    });
    const syncToolContext = (): void => {
      const states = new Map(toolRuntime.service.tools.get().map((state) => [state.toolId, state]));
      context.batch(() => {
        for (const definition of toolDefinitions.get()) {
          const state = states.get(definition.id);
          context.set(definition.context.panelVisible, state?.panelVisible ?? false);
          context.set(definition.context.active, state?.active ?? false);
          context.set(definition.context.focused, state?.focused ?? false);
          context.set(definition.context.hidden, state ? !state.toolbarVisible : false);
        }
      });
    };
    syncToolContext();
    owner.add(toolRuntime.service.tools.subscribeNotify(syncToolContext));
    const runtime: DockRuntime = Object.freeze({
      toolDefinitions,
      workspaceDefinitions,
      tools: toolRuntime.service,
      workspaces: workspaceRuntime.service,
      adapter: focusRuntime.adapter,
    });

    return {
      expose: {
        tools: dockTools,
        workspaces: dockWorkspaces,
        runtime,
        contextKeys: {
          activeToolId,
          focusedToolId,
          activeWorkspaceId,
          focusedWorkspaceId,
        },
      },
    };
  },
});
