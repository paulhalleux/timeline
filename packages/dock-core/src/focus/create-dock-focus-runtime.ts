import { createStore, type ReadonlyStore } from "@ptl/store";
import type { ContributionOwner } from "@ptl/platform-core";

import type { DockFocusTarget } from "../layout/dock-layout-types";
import type { AnyToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeService } from "../tools/tool-runtime-types";
import type { WorkspaceRuntimeService } from "../workspaces/workspace-runtime-types";
import type { DockFocusAdapter, DockFocusRequest } from "./dock-focus-types";

interface DockFocusRuntime {
  readonly adapter: DockFocusAdapter;
  dispose(): void;
}

/**
 * Coordinates tool and workspace focus requests behind one adapter protocol.
 *
 * @param toolDefinitions - Active tool definitions used for typed lookup.
 * @param tools - Tool focus and lifecycle capability.
 * @param workspaces - Workspace focus and lifecycle capability.
 * @param owner - Dock plugin ownership scope.
 * @returns Unified adapter bridge with deterministic fallback.
 * @internal
 */
export const createDockFocusRuntime = (
  toolDefinitions: ReadonlyStore<readonly AnyToolDefinition[]>,
  tools: ToolRuntimeService,
  workspaces: WorkspaceRuntimeService,
  owner: ContributionOwner,
): DockFocusRuntime => {
  const request = createStore<DockFocusRequest | undefined>(undefined, {
    name: "dock.focus-request",
  });
  const recentFocusTargets = createStore<readonly DockFocusTarget[]>(Object.freeze([]), {
    name: "dock.focus-history",
  });
  let confirmedTarget: DockFocusTarget | undefined;
  let fallbackScheduled = false;
  let suppressFallback = false;

  const findTool = (toolId: string): AnyToolDefinition | undefined =>
    toolDefinitions.get().find((definition) => definition.id === toolId);

  const sameTarget = (left: DockFocusTarget, right: DockFocusTarget): boolean =>
    left.type === right.type &&
    (left.type === "tool"
      ? left.toolId === (right as { readonly toolId: string }).toolId
      : left.instanceId === (right as { readonly instanceId: string }).instanceId);

  const remember = (target: DockFocusTarget): void => {
    recentFocusTargets.set(
      Object.freeze(
        [
          target,
          ...recentFocusTargets.get().filter((candidate) => !sameTarget(candidate, target)),
        ].slice(0, 20),
      ),
    );
  };

  const focusFallback = async (): Promise<void> => {
    if (request.get()) return;
    const activeWorkspaceId = workspaces.layout.get().activeInstanceId;
    if (activeWorkspaceId) {
      await workspaces.getInstance(activeWorkspaceId).focus();
      return;
    }
    const activeTool = tools.tools.get().find((tool) => tool.active && tool.panelVisible);
    const definition = activeTool ? findTool(activeTool.toolId) : undefined;
    if (definition) await tools.get(definition).focus();
  };

  const scheduleFallback = (): void => {
    if (fallbackScheduled || suppressFallback) return;
    fallbackScheduled = true;
    queueMicrotask(() => {
      fallbackScheduled = false;
      void focusFallback();
    });
  };

  const clearPrevious = (target: DockFocusTarget): void => {
    const previous = confirmedTarget;
    if (!previous) return;
    if (previous.type === "tool") {
      if (sameTarget(previous, target)) return;
      const definition = findTool(previous.toolId);
      if (definition) tools.reportBlur(definition);
    } else {
      if (sameTarget(previous, target)) return;
      if (
        workspaces.instances.get().some((instance) => instance.instanceId === previous.instanceId)
      ) {
        workspaces.reportBlur(previous.instanceId);
      }
    }
  };

  const confirm = (target: DockFocusTarget, success: boolean): void => {
    if (success) {
      clearPrevious(target);
      confirmedTarget = target;
      remember(target);
    }
    if (target.type === "tool") {
      const definition = findTool(target.toolId);
      if (definition) tools.resolveFocusRequest(definition, success);
    } else if (
      workspaces.instances.get().some((instance) => instance.instanceId === target.instanceId)
    ) {
      workspaces.resolveFocusRequest(target.instanceId, success);
    }
  };

  const subscriptions = [
    tools.focusRequest.subscribe((next) => {
      request.set(
        next
          ? {
              id: `tool:${next.toolId}:${next.revision}`,
              target: { type: "tool", toolId: next.toolId },
            }
          : undefined,
      );
    }),
    workspaces.focusRequest.subscribe((next) => {
      request.set(
        next
          ? {
              id: `workspace:${next.instanceId}:${next.revision}`,
              target: { type: "workspace", instanceId: next.instanceId },
            }
          : undefined,
      );
    }),
    tools.tools.subscribe(() => {
      const target = confirmedTarget;
      if (target?.type !== "tool") return;
      const focused = tools.tools
        .get()
        .some((tool) => tool.toolId === target.toolId && tool.focused);
      if (!focused) {
        confirmedTarget = undefined;
        scheduleFallback();
      }
    }),
    workspaces.instances.subscribe(() => {
      const target = confirmedTarget;
      if (target?.type !== "workspace") return;
      const focused = workspaces.instances
        .get()
        .some((workspace) => workspace.instanceId === target.instanceId && workspace.focused);
      if (!focused) {
        confirmedTarget = undefined;
        scheduleFallback();
      }
    }),
  ];
  for (const subscription of subscriptions) owner.add(subscription);

  const adapter: DockFocusAdapter = Object.freeze({
    request: request.readonly(),
    recentFocusTargets: recentFocusTargets.readonly(),
    resolveFocusRequest(requestId: string, result: { readonly success: boolean }): void {
      const pending = request.get();
      if (!pending || pending.id !== requestId) return;
      confirm(pending.target, result.success);
      request.set(undefined);
    },
    reportFocus(target: DockFocusTarget): void {
      confirm(target, true);
    },
    reportBlur(target: DockFocusTarget): void {
      suppressFallback = true;
      try {
        if (target.type === "tool") {
          const definition = findTool(target.toolId);
          if (definition) tools.reportBlur(definition);
        } else if (
          workspaces.instances.get().some((instance) => instance.instanceId === target.instanceId)
        ) {
          workspaces.reportBlur(target.instanceId);
        }
        if (confirmedTarget && sameTarget(confirmedTarget, target)) {
          confirmedTarget = undefined;
        }
      } finally {
        suppressFallback = false;
      }
    },
  });

  return {
    adapter,
    dispose() {
      request.dispose();
      recentFocusTargets.dispose();
    },
  };
};
