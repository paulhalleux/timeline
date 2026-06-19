import { createDerivedStore, createStore, type DerivedStore, type ReadonlyStore } from "@ptl/store";
import {
  createAction,
  createToggleAction,
  type ContributionOwner,
  type OwnedActionService,
} from "@ptl/platform-core";
import type { WritableDraft } from "immer";

import type { ToolActions } from "../actions/tool-actions";
import type { DockCommandResult, DockToolCommand } from "../commands/dock-command";
import { createEmptyToolPlacements } from "../layout/create-empty-layout";
import type {
  DockDimensions,
  DockFocusTarget,
  DockLayoutState,
  ToolPlacementState,
} from "../layout/dock-layout-types";
import type { ToolPlacement } from "../placements/tool-placement";
import type { WorkspaceLayoutState } from "../workspaces/workspace-runtime-types";
import { resolveToolbarItems, type DockToolbars } from "../toolbars/toolbar-model";
import { resolveToolContextMenu } from "../toolbars/tool-context-menu";
import type { AnyToolDefinition, ToolDefinition } from "./tool-definition";
import {
  InvalidPlacementSizeError,
  InvalidToolOrderError,
  PlacementCannotResizeError,
  ToolCannotHideError,
  ToolCannotToggleError,
  ToolNotInPlacementError,
  UnknownToolError,
} from "./tool-errors";
import { createDefaultToolPresentation } from "./tool-presentation";
import type {
  ToolFocusRequest,
  ToolHandle,
  ToolRuntimeService,
  ToolRuntimeState,
} from "./tool-runtime-types";
import { assertToolCanMoveTo } from "./tool-validation";

interface ToolRootState {
  readonly tools: readonly ToolRuntimeState[];
  readonly placements: Readonly<Record<ToolPlacement, ToolPlacementState>>;
  readonly dimensions: DockDimensions;
  readonly focused?: DockFocusTarget;
  readonly focusRequest?: ToolFocusRequest;
  readonly revision: number;
}

interface ToolRuntime {
  readonly service: ToolRuntimeService;
  dispose(): void;
}

const unique = <TValue>(values: readonly TValue[]): readonly TValue[] =>
  Object.freeze([...new Set(values)]);

/**
 * Creates the singleton tool runtime and fixed-placement command engine.
 *
 * @param definitions - Active tool contributions.
 * @param workspaceLayout - Separate central workspace layout.
 * @param actions - Owned platform action registration capability.
 * @param owner - Dock plugin ownership scope.
 * @returns Tool runtime service and deterministic cleanup.
 * @internal
 */
export const createToolRuntime = (
  definitions: ReadonlyStore<readonly AnyToolDefinition[]>,
  workspaceLayout: ReadonlyStore<WorkspaceLayoutState>,
  actions: OwnedActionService,
  owner: ContributionOwner,
): ToolRuntime => {
  const root = createStore<ToolRootState>(
    {
      tools: Object.freeze([]),
      placements: createEmptyToolPlacements(),
      dimensions: {
        leftWidth: 320,
        rightWidth: 320,
        bottomHeight: 240,
        bottomSplit: 0.5,
      },
      revision: 0,
    },
    { name: "dock.tools" },
  );
  const definitionById = new Map<string, AnyToolDefinition>();
  const handles = new Map<object, ToolHandle<unknown>>();
  const actionsByDefinition = new Map<object, ToolActions>();
  const handleStores = new Map<
    object,
    {
      readonly snapshot: DerivedStore<ToolRuntimeState<unknown>>;
      readonly state: DerivedStore<unknown>;
    }
  >();
  let focusRevision = 0;

  const tools = createDerivedStore(root, (value) => value.tools, {
    name: "dock.tool-states",
  });
  const focusRequest = createDerivedStore(root, (value) => value.focusRequest, {
    name: "dock.tool-focus-request",
  });
  const toolbars = createDerivedStore(
    root,
    (value): DockToolbars => {
      const entries = value.tools.map((state) => ({
        definition: definitionById.get(state.toolId)!,
        presentation: state,
        active: state.active,
      }));
      return Object.freeze({
        left: resolveToolbarItems("left", entries),
        right: resolveToolbarItems("right", entries),
      });
    },
    { name: "dock.toolbars" },
  );
  const layout = createDerivedStore(
    [root, workspaceLayout] as const,
    (value, workspace): DockLayoutState =>
      Object.freeze({
        tools: value.placements,
        workspace,
        dimensions: value.dimensions,
        focused: value.focused,
        revision: value.revision,
      }),
    { name: "dock.layout" },
  );

  const requireDefinition = <TState>(
    definition: ToolDefinition<TState>,
  ): ToolDefinition<TState> => {
    if (!definitions.get().includes(definition)) {
      throw new UnknownToolError(definition.id);
    }
    return definition;
  };

  const requireState = (toolId: string): ToolRuntimeState => {
    const state = root.get().tools.find((candidate) => candidate.toolId === toolId);
    if (!state) throw new UnknownToolError(toolId);
    return state;
  };

  const findTool = (
    value: WritableDraft<ToolRootState>,
    toolId: string,
  ): WritableDraft<ToolRuntimeState> => {
    const state = value.tools.find((candidate) => candidate.toolId === toolId);
    if (!state) throw new UnknownToolError(toolId);
    return state;
  };

  const removeFromPlacement = (
    placement: WritableDraft<ToolPlacementState>,
    toolId: string,
  ): void => {
    const index = placement.toolIds.indexOf(toolId);
    if (index >= 0) placement.toolIds.splice(index, 1);
    if (placement.activeToolId === toolId) {
      placement.activeToolId = undefined;
    }
  };

  const insertIntoPlacement = (
    placement: WritableDraft<ToolPlacementState>,
    toolId: string,
    index?: number,
  ): void => {
    removeFromPlacement(placement, toolId);
    const target =
      index === undefined
        ? placement.toolIds.length
        : Math.max(0, Math.min(index, placement.toolIds.length));
    placement.toolIds.splice(target, 0, toolId);
  };

  const deactivatePlacement = (
    value: WritableDraft<ToolRootState>,
    placement: WritableDraft<ToolPlacementState>,
    exceptToolId?: string,
  ): void => {
    const activeId = placement.activeToolId;
    if (!activeId || activeId === exceptToolId) return;
    const active = findTool(value, activeId);
    active.panelVisible = false;
    active.active = false;
    active.focused = false;
    placement.activeToolId = undefined;
  };

  const normalizeSize = (placement: ToolPlacement, size: number, activeToolId?: string): number => {
    const definition = activeToolId ? definitionById.get(activeToolId) : undefined;
    if (!definition) return Math.max(0, size);
    const minimum = placement.startsWith("bottom-")
      ? definition.constraints.minHeight
      : definition.constraints.minWidth;
    const maximum = placement.startsWith("bottom-")
      ? definition.constraints.maxHeight
      : definition.constraints.maxWidth;
    return Math.min(Math.max(size, minimum), maximum ?? Number.POSITIVE_INFINITY);
  };

  const sharedPlacements = (placement: ToolPlacement): readonly ToolPlacement[] =>
    placement === "left-top" || placement === "left-bottom"
      ? ["left-top", "left-bottom"]
      : placement === "right-top" || placement === "right-bottom"
        ? ["right-top", "right-bottom"]
        : ["bottom-left", "bottom-right"];

  const sharedConstraints = (
    value: ToolRootState | WritableDraft<ToolRootState>,
    placement: ToolPlacement,
  ): {
    readonly minimum: number;
    readonly maximum?: number;
    readonly resizable: boolean;
  } => {
    const definitions = sharedPlacements(placement)
      .map((candidate) => value.placements[candidate].activeToolId)
      .filter((toolId): toolId is string => toolId !== undefined)
      .map((toolId) => definitionById.get(toolId))
      .filter((definition): definition is AnyToolDefinition => definition !== undefined);
    const isBottom = placement.startsWith("bottom-");
    const minimum = Math.max(
      0,
      ...definitions.map((definition) =>
        isBottom ? definition.constraints.minHeight : definition.constraints.minWidth,
      ),
    );
    const maxima = definitions
      .map((definition) =>
        isBottom ? definition.constraints.maxHeight : definition.constraints.maxWidth,
      )
      .filter((maximum): maximum is number => maximum !== undefined);
    return {
      minimum,
      maximum: maxima.length > 0 ? Math.max(minimum, Math.min(...maxima)) : undefined,
      resizable: definitions.every((definition) => definition.constraints.resizable),
    };
  };

  const applySharedSize = (
    value: WritableDraft<ToolRootState>,
    placement: ToolPlacement,
    requestedSize: number,
  ): number => {
    const constraints = sharedConstraints(value, placement);
    const applied = Math.min(
      Math.max(requestedSize, constraints.minimum),
      constraints.maximum ?? Number.POSITIVE_INFINITY,
    );
    if (placement === "left-top" || placement === "left-bottom") {
      value.dimensions.leftWidth = applied;
    } else if (placement === "right-top" || placement === "right-bottom") {
      value.dimensions.rightWidth = applied;
    } else {
      value.dimensions.bottomHeight = applied;
    }
    for (const candidate of sharedPlacements(placement)) {
      value.placements[candidate].size = applied;
    }
    return applied;
  };

  const validateCommand = (command: DockToolCommand): void => {
    if (command.type === "resize-placement") {
      if (!Number.isFinite(command.size) || command.size < 0) {
        throw new InvalidPlacementSizeError(command.size);
      }
      if (!sharedConstraints(root.get(), command.placement).resizable) {
        throw new PlacementCannotResizeError(command.placement);
      }
      return;
    }
    if (command.type === "resize-bottom-split") {
      if (!Number.isFinite(command.ratio)) {
        throw new InvalidPlacementSizeError(command.ratio);
      }
      return;
    }
    if (command.type === "collapse-placement") {
      return;
    }
    const definition = requireDefinition(command.tool);
    const current = requireState(definition.id);
    if (command.type === "reorder-tool" && command.placement !== current.placement) {
      throw new ToolNotInPlacementError(definition.id, command.placement);
    }
    if (command.type === "move-tool" && command.placement !== current.placement) {
      assertToolCanMoveTo(definition, command.placement);
    }
    if (command.type === "hide-tool" && !definition.constraints.hideable) {
      throw new ToolCannotHideError(definition.id);
    }
    if (command.type === "toggle-tool" && !definition.constraints.toggleable) {
      throw new ToolCannotToggleError(definition.id);
    }
    if (
      (command.type === "move-tool" || command.type === "reorder-tool") &&
      command.index !== undefined &&
      (!Number.isInteger(command.index) || command.index < 0)
    ) {
      throw new InvalidToolOrderError(command.index);
    }
  };

  const execute = async (command: DockToolCommand): Promise<DockCommandResult> => {
    validateCommand(command);
    const before = root.get();
    const affectedTools: string[] = [];
    const affectedPlacements: ToolPlacement[] = [];
    let changed = false;
    let resize: DockCommandResult["resize"];

    root.update((value) => {
      const mark = (toolIds: readonly string[], placements: readonly ToolPlacement[]): void => {
        changed = true;
        affectedTools.push(...toolIds);
        affectedPlacements.push(...placements);
      };

      if (command.type === "resize-placement") {
        const previous = value.placements[command.placement].size;
        const applied = applySharedSize(value, command.placement, command.size);
        if (previous !== applied) {
          mark([], sharedPlacements(command.placement));
        }
        resize = {
          requestedSize: command.size,
          appliedSize: applied,
          clamped: applied !== command.size,
          placement: command.placement,
        };
      } else if (command.type === "resize-bottom-split") {
        const ratio = Math.min(Math.max(command.ratio, 0), 1);
        if (value.dimensions.bottomSplit !== ratio) {
          value.dimensions.bottomSplit = ratio;
          mark([], ["bottom-left", "bottom-right"]);
        }
      } else if (command.type === "collapse-placement") {
        const placement = value.placements[command.placement];
        if (!placement.collapsed || placement.activeToolId) {
          if (placement.activeToolId) {
            const active = findTool(value, placement.activeToolId);
            active.panelVisible = false;
            active.active = false;
            active.focused = false;
            placement.activeToolId = undefined;
          }
          placement.collapsed = true;
          mark([], [command.placement]);
        }
      } else {
        const tool = findTool(value, command.tool.id);
        const currentPlacement = value.placements[tool.placement];
        const show = (requestFocus: boolean): void => {
          if (!tool.toolbarVisible) {
            tool.toolbarVisible = true;
            insertIntoPlacement(currentPlacement, tool.toolId, tool.toolbarOrder);
          }
          deactivatePlacement(value, currentPlacement, tool.toolId);
          tool.panelVisible = true;
          tool.active = true;
          tool.focused = false;
          currentPlacement.activeToolId = tool.toolId;
          currentPlacement.collapsed = false;
          applySharedSize(value, tool.placement, currentPlacement.size);
          if (requestFocus) {
            value.focusRequest = {
              toolId: tool.toolId,
              revision: ++focusRevision,
            };
          }
          mark([tool.toolId], [tool.placement]);
        };

        switch (command.type) {
          case "show-tool":
            if (!tool.panelVisible || !tool.toolbarVisible || !tool.active) {
              show(false);
            }
            break;
          case "focus-tool":
            show(true);
            break;
          case "toggle-tool":
            if (!tool.toolbarVisible || !tool.panelVisible) {
              show(false);
            } else {
              tool.panelVisible = false;
              tool.active = false;
              tool.focused = false;
              currentPlacement.activeToolId = undefined;
              if (value.focused?.type === "tool" && value.focused.toolId === tool.toolId) {
                value.focused = undefined;
              }
              mark([tool.toolId], [tool.placement]);
            }
            break;
          case "hide-tool":
            if (tool.toolbarVisible || tool.panelVisible) {
              tool.toolbarVisible = false;
              tool.panelVisible = false;
              tool.active = false;
              tool.focused = false;
              removeFromPlacement(currentPlacement, tool.toolId);
              if (value.focused?.type === "tool" && value.focused.toolId === tool.toolId) {
                value.focused = undefined;
              }
              mark([tool.toolId], [tool.placement]);
            }
            break;
          case "restore-tool":
            if (!tool.toolbarVisible) {
              tool.toolbarVisible = true;
              tool.panelVisible = false;
              tool.active = false;
              insertIntoPlacement(currentPlacement, tool.toolId, tool.toolbarOrder);
              mark([tool.toolId], [tool.placement]);
            }
            break;
          case "move-tool": {
            const wasFocused = tool.focused;
            const sourcePlacement = tool.placement;
            const targetPlacement = command.placement;
            const target = value.placements[targetPlacement];
            if (tool.toolbarVisible) {
              removeFromPlacement(currentPlacement, tool.toolId);
              insertIntoPlacement(target, tool.toolId, command.index);
            }
            if (tool.panelVisible || command.showPanel) {
              deactivatePlacement(value, target, tool.toolId);
              tool.panelVisible = true;
              tool.active = true;
              target.activeToolId = tool.toolId;
            }
            tool.placement = targetPlacement;
            if (wasFocused) {
              tool.focused = false;
              value.focused = undefined;
              value.focusRequest = {
                toolId: tool.toolId,
                revision: ++focusRevision,
              };
            }
            if (command.index !== undefined) tool.toolbarOrder = command.index;
            currentPlacement.size = normalizeSize(
              sourcePlacement,
              currentPlacement.size,
              currentPlacement.activeToolId,
            );
            target.size = normalizeSize(targetPlacement, target.size, target.activeToolId);
            applySharedSize(value, sourcePlacement, currentPlacement.size);
            applySharedSize(value, targetPlacement, target.size);
            mark([tool.toolId], [sourcePlacement, targetPlacement]);
            break;
          }
          case "reorder-tool": {
            const placement = value.placements[command.placement];
            insertIntoPlacement(placement, tool.toolId, command.index);
            tool.toolbarOrder = command.index;
            mark([tool.toolId], [command.placement]);
            break;
          }
        }
      }

      if (changed) value.revision += 1;
    });

    return Object.freeze({
      changed: root.get() !== before && changed,
      revision: root.get().revision,
      affectedTools: unique(affectedTools),
      affectedPlacements: unique(affectedPlacements),
      resize,
    });
  };

  const createHandle = <TState>(definition: ToolDefinition<TState>): ToolHandle<TState> => {
    const existing = handles.get(definition);
    if (existing) return existing as ToolHandle<TState>;

    const toolSnapshot = createDerivedStore(
      root,
      (value) =>
        value.tools.find(
          (candidate) => candidate.toolId === definition.id,
        ) as ToolRuntimeState<TState>,
      { name: `dock.tool:${definition.id}` },
    );
    const state = createDerivedStore(toolSnapshot, (value) => value.state, {
      name: `dock.tool-state:${definition.id}`,
    });
    owner.add(toolSnapshot);
    owner.add(state);
    handleStores.set(definition, {
      snapshot: toolSnapshot as DerivedStore<ToolRuntimeState<unknown>>,
      state,
    });

    const handle: ToolHandle<TState> = Object.freeze({
      definition,
      actions: actionsByDefinition.get(definition)!,
      snapshot: toolSnapshot,
      state,
      updateState(updater: Parameters<ToolHandle<TState>["updateState"]>[0]): void {
        requireState(definition.id);
        root.update((value) => {
          const tool = findTool(value, definition.id);
          updater(tool.state as never);
          value.revision += 1;
        });
      },
      show: () => execute({ type: "show-tool", tool: definition }),
      toggle: () => execute({ type: "toggle-tool", tool: definition }),
      hide: () => execute({ type: "hide-tool", tool: definition }),
      restore: () => execute({ type: "restore-tool", tool: definition }),
      focus: () => execute({ type: "focus-tool", tool: definition }),
      move: (placement: ToolPlacement) =>
        execute({ type: "move-tool", tool: definition, placement }),
    });
    handles.set(definition, handle as ToolHandle<unknown>);
    return handle;
  };

  const reconcileDefinitions = (nextDefinitions: readonly AnyToolDefinition[]): void => {
    const nextById = new Map(nextDefinitions.map((definition) => [definition.id, definition]));
    for (const [definition, stores] of handleStores) {
      if (nextDefinitions.includes(definition as AnyToolDefinition)) continue;
      stores.state.dispose();
      stores.snapshot.dispose();
      handleStores.delete(definition);
      handles.delete(definition);
    }
    definitionById.clear();
    for (const definition of nextDefinitions) {
      definitionById.set(definition.id, definition);
      if (actionsByDefinition.has(definition)) continue;
      const generated: ToolActions = Object.freeze({
        show: actions.register(
          createAction({
            id: `${definition.id}.show`,
            title: `Show ${definition.title}`,
            handler: async () => {
              await execute({ type: "show-tool", tool: definition });
            },
          }),
        ),
        toggle: actions.register(
          createToggleAction({
            id: `${definition.id}.toggle`,
            title: `Toggle ${definition.title}`,
            checked: definition.context.panelVisible,
            handler: async () => {
              await execute({ type: "toggle-tool", tool: definition });
            },
          }),
        ),
        hide: actions.register(
          createAction({
            id: `${definition.id}.hide`,
            title: `Hide ${definition.title}`,
            handler: async () => {
              await execute({ type: "hide-tool", tool: definition });
            },
          }),
        ),
        restore: actions.register(
          createAction({
            id: `${definition.id}.restore`,
            title: `Restore ${definition.title}`,
            handler: async () => {
              await execute({ type: "restore-tool", tool: definition });
            },
          }),
        ),
        focus: actions.register(
          createAction({
            id: `${definition.id}.focus`,
            title: `Focus ${definition.title}`,
            handler: async () => {
              await execute({ type: "focus-tool", tool: definition });
            },
          }),
        ),
        move: actions.register(
          createAction<
            {
              placement: ToolPlacement;
              index?: number;
              showPanel?: boolean;
            },
            void
          >({
            id: `${definition.id}.move`,
            title: `Move ${definition.title}`,
            handler: async ({ input }) => {
              await execute({
                type: "move-tool",
                tool: definition,
                ...input,
              });
            },
          }),
        ),
      });
      actionsByDefinition.set(definition, generated);
    }

    root.update((value) => {
      let changed = false;
      for (let index = value.tools.length - 1; index >= 0; index -= 1) {
        const tool = value.tools[index]!;
        if (nextById.has(tool.toolId)) continue;
        removeFromPlacement(value.placements[tool.placement], tool.toolId);
        if (value.focused?.type === "tool" && value.focused.toolId === tool.toolId) {
          value.focused = undefined;
        }
        value.tools.splice(index, 1);
        changed = true;
      }
      for (const definition of nextDefinitions) {
        if (value.tools.some((tool) => tool.toolId === definition.id)) continue;
        const presentation = createDefaultToolPresentation(definition);
        if (presentation.panelVisible) {
          deactivatePlacement(value, value.placements[presentation.placement], definition.id);
        }
        value.tools.push({
          toolId: definition.id,
          ...presentation,
          active: presentation.panelVisible,
          focused: false,
          state: definition.createState(),
        });
        insertIntoPlacement(value.placements[presentation.placement], definition.id);
        if (presentation.panelVisible) {
          value.placements[presentation.placement].activeToolId = definition.id;
        }
        changed = true;
      }
      value.tools.sort(
        (left, right) =>
          left.toolbarOrder - right.toolbarOrder || left.toolId.localeCompare(right.toolId),
      );
      if (changed) value.revision += 1;
    });
  };

  reconcileDefinitions(definitions.get());
  const definitionSubscription = definitions.subscribe(reconcileDefinitions);

  const service: ToolRuntimeService = Object.freeze({
    tools,
    layout,
    toolbars,
    focusRequest,
    get<TState>(definition: ToolDefinition<TState>): ToolHandle<TState> {
      requireDefinition(definition);
      return createHandle(definition);
    },
    getActions(definition: AnyToolDefinition): ToolActions {
      requireDefinition(definition);
      return actionsByDefinition.get(definition)!;
    },
    getContextMenu(definition: AnyToolDefinition) {
      requireDefinition(definition);
      return resolveToolContextMenu(definition, requireState(definition.id));
    },
    execute,
    resolveFocusRequest(definition: AnyToolDefinition, success: boolean): void {
      requireDefinition(definition);
      root.update((value) => {
        const tool = findTool(value, definition.id);
        if (success && tool.active && tool.panelVisible) {
          for (const candidate of value.tools) {
            candidate.focused = candidate.toolId === definition.id;
          }
          value.focused = { type: "tool", toolId: definition.id };
        }
        if (value.focusRequest?.toolId === definition.id) {
          value.focusRequest = undefined;
        }
        value.revision += 1;
      });
    },
    reportBlur(definition: AnyToolDefinition): void {
      requireDefinition(definition);
      root.update((value) => {
        const tool = findTool(value, definition.id);
        if (!tool.focused) return;
        tool.focused = false;
        if (value.focused?.type === "tool" && value.focused.toolId === definition.id) {
          value.focused = undefined;
        }
        value.revision += 1;
      });
    },
  });

  return {
    service,
    dispose() {
      definitionSubscription.dispose();
      tools.dispose();
      layout.dispose();
      toolbars.dispose();
      focusRequest.dispose();
      root.dispose();
    },
  };
};
