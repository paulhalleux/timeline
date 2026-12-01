import {
  and,
  createActionMenuItem,
  createExtensionPoint,
  createPlugin,
  createSubmenuMenuItem,
  createToggleMenuItem,
  equals,
  type ContextKey,
  type ExtensionPoint,
} from "@ptl/platform-core";

import { createDockFocusRuntime } from "../focus/create-dock-focus-runtime";
import {
  activeToolId,
  activeWorkspaceId,
  focusedToolId,
  focusedWorkspaceId,
} from "../focus/dock-focus-context";
import {
  hiddenLeftToolsMenu,
  hiddenRightToolsMenu,
  panelsMenu,
  viewMenu,
} from "../menus/dock-menus";
import { createResolvedDock } from "../resolved/create-resolved-dock";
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
  readonly menus: {
    readonly view: typeof viewMenu;
    readonly panels: typeof panelsMenu;
    readonly hiddenLeft: typeof hiddenLeftToolsMenu;
    readonly hiddenRight: typeof hiddenRightToolsMenu;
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
  setup({ actions, context, extensions, menus, owner }) {
    extensions.register(dockTools);
    extensions.register(dockWorkspaces);
    extensions.register(viewMenu.items);
    extensions.register(panelsMenu.items);
    extensions.register(hiddenLeftToolsMenu.items);
    extensions.register(hiddenRightToolsMenu.items);
    menus.register(viewMenu);
    menus.register(panelsMenu);
    menus.register(hiddenLeftToolsMenu);
    menus.register(hiddenRightToolsMenu);
    menus.contribute(
      createSubmenuMenuItem({
        id: "view.panels.item",
        menu: viewMenu,
        submenu: panelsMenu,
      }),
    );

    const workspaceDefinitions = extensions.select(dockWorkspaces);
    const workspaceRuntime = createWorkspaceRuntime(workspaceDefinitions, owner);
    owner.add(workspaceRuntime);
    const toolDefinitions = extensions.select(dockTools);
    const toolRuntime = createToolRuntime(
      toolDefinitions,
      workspaceRuntime.service.layout,
      actions,
      owner,
    );
    owner.add(toolRuntime);
    extensions.derive({
      id: "dock.panels-menu-items",
      source: dockTools,
      target: panelsMenu.items,
      key: (item) => item.id,
      derive: (tools) =>
        tools.map((tool) =>
          createToggleMenuItem({
            id: `view.panels.${tool.id}`,
            menu: panelsMenu,
            title: tool.title,
            action: toolRuntime.service.getActions(tool).toggle,
            checked: tool.context.panelVisible,
            order: tool.toolbarOrder,
          }),
        ),
    });
    extensions.derive({
      id: "dock.hidden-left-menu-items",
      source: dockTools,
      target: hiddenLeftToolsMenu.items,
      key: (item) => item.id,
      derive: (tools) =>
        tools.map((tool) =>
          createActionMenuItem({
            id: `dock.hidden.left.${tool.id}`,
            menu: hiddenLeftToolsMenu,
            title: tool.title,
            action: toolRuntime.service.getActions(tool).show,
            when: and(tool.context.hidden, equals(tool.context.toolbarSide, "left")),
            order: tool.toolbarOrder,
          }),
        ),
    });
    extensions.derive({
      id: "dock.hidden-right-menu-items",
      source: dockTools,
      target: hiddenRightToolsMenu.items,
      key: (item) => item.id,
      derive: (tools) =>
        tools.map((tool) =>
          createActionMenuItem({
            id: `dock.hidden.right.${tool.id}`,
            menu: hiddenRightToolsMenu,
            title: tool.title,
            action: toolRuntime.service.getActions(tool).show,
            when: and(tool.context.hidden, equals(tool.context.toolbarSide, "right")),
            order: tool.toolbarOrder,
          }),
        ),
    });
    const focusRuntime = createDockFocusRuntime(
      toolDefinitions,
      toolRuntime.service,
      workspaceRuntime.service,
      owner,
    );
    owner.add(focusRuntime);
    const resolved = createResolvedDock(
      toolRuntime.service,
      workspaceRuntime.service,
      toolDefinitions,
      workspaceDefinitions,
      menus.select(hiddenLeftToolsMenu),
      menus.select(hiddenRightToolsMenu),
      owner,
    );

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
          if (state) {
            context.set(
              definition.context.toolbarSide,
              state.placement === "left-top" ||
                state.placement === "left-bottom" ||
                state.placement === "bottom-left"
                ? "left"
                : "right",
            );
          }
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
      resolved: resolved.model,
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
        menus: {
          view: viewMenu,
          panels: panelsMenu,
          hiddenLeft: hiddenLeftToolsMenu,
          hiddenRight: hiddenRightToolsMenu,
        },
      },
    };
  },
});
