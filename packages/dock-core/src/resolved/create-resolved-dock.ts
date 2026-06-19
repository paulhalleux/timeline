import { createDerivedStore } from "@ptl/store";
import type { ContributionOwner, ResolvedMenuModel } from "@ptl/platform-core";

import type { DockFocusTarget, DockLayoutState } from "../layout/dock-layout-types";
import { toolPlacements, type ToolPlacement } from "../placements/tool-placement";
import type { DockToolbarSide } from "../toolbars/toolbar-model";
import type { AnyToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeService, ToolRuntimeState } from "../tools/tool-runtime-types";
import type { AnyWorkspaceDefinition } from "../workspaces/workspace-definition";
import type { WorkspaceRuntimeService } from "../workspaces/workspace-runtime-types";
import type {
  ResolvedDockHiddenToolsItem,
  ResolvedDockModel,
  ResolvedDockService,
  ResolvedDockToolbar,
  ResolvedDockToolbarItem,
  ResolvedDockToolButton,
  ResolvedToolPanel,
  ResolvedToolPlacement,
  ResolvedWorkspaceArea,
  ResolvedWorkspaceTab,
} from "./resolved-dock-types";

/**
 * Creates the immutable adapter-facing Dock model.
 *
 * @param tools - Tool state, commands, context menus, and layout capability.
 * @param workspaces - Central workspace runtime capability.
 * @param toolDefinitions - Active tool definition list.
 * @param workspaceDefinitions - Active workspace definition list.
 * @param hiddenLeftMenu - Resolved hidden-left restore menu.
 * @param hiddenRightMenu - Resolved hidden-right restore menu.
 * @param owner - Dock plugin ownership scope.
 * @returns Stable resolved model service.
 * @internal
 */
export const createResolvedDock = (
  tools: ToolRuntimeService,
  workspaces: WorkspaceRuntimeService,
  toolDefinitions: import("@ptl/store").ReadonlyStore<readonly AnyToolDefinition[]>,
  workspaceDefinitions: import("@ptl/store").ReadonlyStore<readonly AnyWorkspaceDefinition[]>,
  hiddenLeftMenu: import("@ptl/store").ReadonlyStore<ResolvedMenuModel>,
  hiddenRightMenu: import("@ptl/store").ReadonlyStore<ResolvedMenuModel>,
  owner: ContributionOwner,
): ResolvedDockService => {
  let workspaceSignature = "";
  let cachedWorkspace: ResolvedWorkspaceArea | undefined;
  const model = createDerivedStore(
    [
      tools.tools,
      tools.layout,
      workspaces.instances,
      toolDefinitions,
      workspaceDefinitions,
      hiddenLeftMenu,
      hiddenRightMenu,
    ] as const,
    (
      toolStates,
      layout,
      workspaceInstances,
      activeToolDefinitions,
      activeWorkspaceDefinitions,
      leftHiddenMenu,
      rightHiddenMenu,
    ): ResolvedDockModel => {
      const toolsById = new Map(
        activeToolDefinitions.map((definition) => [definition.id, definition]),
      );
      const statesById = new Map(toolStates.map((state) => [state.toolId, state]));
      const workspacesById = new Map(
        activeWorkspaceDefinitions.map((definition) => [definition.id, definition]),
      );

      const resolveButton = (
        definition: AnyToolDefinition,
        state: ToolRuntimeState,
      ): ResolvedDockToolButton =>
        Object.freeze({
          type: "tool",
          tool: definition,
          title: definition.title,
          placement: state.placement,
          panelVisible: state.panelVisible,
          active: state.active,
          draggable: definition.constraints.movable,
          contextMenu: tools.getContextMenu(definition),
          dragData: Object.freeze({
            toolId: definition.id,
            sourcePlacement: state.placement,
            allowedPlacements: definition.allowedPlacements,
            movable: definition.constraints.movable,
          }),
        });

      const resolveToolbar = (
        side: DockToolbarSide,
        hiddenMenu: ResolvedMenuModel,
      ): ResolvedDockToolbar => {
        const topItems: ResolvedDockToolbarItem[] = [];
        const bottomItems: ResolvedDockToolbarItem[] = [];
        const definitions = activeToolDefinitions
          .filter((definition) => {
            const state = statesById.get(definition.id);
            if (!state?.toolbarVisible) return false;
            return side === "left"
              ? state.placement === "left-top" ||
                  state.placement === "left-bottom" ||
                  state.placement === "bottom-left"
              : state.placement === "right-top" ||
                  state.placement === "right-bottom" ||
                  state.placement === "bottom-right";
          })
          .sort((left, right) => {
            const leftState = statesById.get(left.id)!;
            const rightState = statesById.get(right.id)!;
            return (
              leftState.toolbarOrder - rightState.toolbarOrder || left.id.localeCompare(right.id)
            );
          });
        for (const definition of definitions) {
          const state = statesById.get(definition.id)!;
          const item = resolveButton(definition, state);
          if (state.placement === "left-top" || state.placement === "right-top") {
            topItems.push(item);
          } else {
            bottomItems.push(item);
          }
        }
        const hiddenToolIds = activeToolDefinitions
          .filter((definition) => {
            const state = statesById.get(definition.id);
            if (!state || state.toolbarVisible) return false;
            return side === "left"
              ? state.placement === "left-top" ||
                  state.placement === "left-bottom" ||
                  state.placement === "bottom-left"
              : state.placement === "right-top" ||
                  state.placement === "right-bottom" ||
                  state.placement === "bottom-right";
          })
          .map((definition) => definition.id);
        if (hiddenToolIds.length > 0) {
          const marker: ResolvedDockHiddenToolsItem = Object.freeze({
            type: "hidden-tools",
            side,
            hiddenToolIds: Object.freeze(hiddenToolIds),
            menu: hiddenMenu,
          });
          bottomItems.push(marker);
        }
        return Object.freeze({
          side,
          topItems: Object.freeze(topItems),
          bottomItems: Object.freeze(bottomItems),
        });
      };

      const resolvePlacement = (
        placement: ToolPlacement,
        currentLayout: DockLayoutState,
      ): ResolvedToolPlacement => {
        const placementState = currentLayout.tools[placement];
        const activeState = placementState.activeToolId
          ? statesById.get(placementState.activeToolId)
          : undefined;
        const activeDefinition = activeState ? toolsById.get(activeState.toolId) : undefined;
        const isBottom = placement.startsWith("bottom-");
        const activeTool: ResolvedToolPanel | undefined =
          activeDefinition && activeState
            ? Object.freeze({
                tool: activeDefinition,
                rendererId: activeDefinition.rendererId,
                state: activeState,
                contextMenu: tools.getContextMenu(activeDefinition),
              })
            : undefined;
        return Object.freeze({
          placement,
          size: placementState.size,
          activeTool,
          availableToolIds: placementState.toolIds,
          minSize: activeDefinition
            ? isBottom
              ? activeDefinition.constraints.minHeight
              : activeDefinition.constraints.minWidth
            : 0,
          maxSize: activeDefinition
            ? isBottom
              ? activeDefinition.constraints.maxHeight
              : activeDefinition.constraints.maxWidth
            : undefined,
          resizable: activeDefinition?.constraints.resizable ?? false,
          visible: activeTool !== undefined,
          acceptsDrop: activeToolDefinitions.some(
            (definition) =>
              definition.constraints.movable && definition.allowedPlacements.includes(placement),
          ),
        });
      };

      const nextWorkspaceSignature = JSON.stringify([
        workspaceInstances,
        activeWorkspaceDefinitions.map((definition) => [
          definition.id,
          definition.rendererId,
          definition.title,
        ]),
      ]);
      let workspace = cachedWorkspace;
      if (!workspace || nextWorkspaceSignature !== workspaceSignature) {
        const tabs = workspaceInstances
          .map((instance): ResolvedWorkspaceTab | undefined => {
            const definition = workspacesById.get(instance.workspaceId);
            if (!definition) return undefined;
            return Object.freeze({
              definition,
              instance,
              rendererId: definition.rendererId,
              active: instance.active,
              focused: instance.focused,
            });
          })
          .filter((tab): tab is ResolvedWorkspaceTab => tab !== undefined);
        workspace = Object.freeze({
          tabs: Object.freeze(tabs),
          active: tabs.find((tab) => tab.active),
          focused: tabs.some((tab) => tab.focused),
        });
        workspaceSignature = nextWorkspaceSignature;
        cachedWorkspace = workspace;
      }
      const focusedTool = toolStates.find((state) => state.focused);
      const focusedWorkspace = workspaceInstances.find((instance) => instance.focused);
      const placements = Object.fromEntries(
        toolPlacements.map((placement) => [placement, resolvePlacement(placement, layout)]),
      ) as Record<ToolPlacement, ResolvedToolPlacement>;
      const focused: DockFocusTarget | undefined = focusedTool
        ? { type: "tool", toolId: focusedTool.toolId }
        : focusedWorkspace
          ? {
              type: "workspace",
              instanceId: focusedWorkspace.instanceId,
            }
          : undefined;

      return Object.freeze({
        leftToolbar: resolveToolbar("left", leftHiddenMenu),
        rightToolbar: resolveToolbar("right", rightHiddenMenu),
        placements: Object.freeze(placements),
        workspace,
        dimensions: layout.dimensions,
        focused,
      });
    },
    {
      equality: (left, right) => JSON.stringify(left) === JSON.stringify(right),
      name: "dock.resolved",
    },
  );
  owner.add(model);
  return Object.freeze({ model });
};
