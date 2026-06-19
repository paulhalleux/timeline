import type { AnyToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeState } from "../tools/tool-runtime-types";
import type { WorkspaceInstanceState } from "../workspaces/workspace-runtime-types";
import type { WritableDraft } from "immer";
import { toolPlacements } from "../placements/tool-placement";
import { createEmptyToolPlacements } from "./create-empty-layout";
import type { DockLayoutState, ToolPlacementState } from "./dock-layout-types";

/** Tool definition paired with the runtime state being validated. */
export interface ToolLayoutEntry {
  readonly definition: AnyToolDefinition;
  readonly state: ToolRuntimeState;
}

/** Thrown when a Dock layout violates one or more canonical invariants. */
export class DockLayoutValidationError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(`Invalid Dock layout: ${issues.join("; ")}`);
    this.name = "DockLayoutValidationError";
  }
}

const normalizedSize = (
  placement: ToolPlacementState,
  active: ToolLayoutEntry | undefined,
): number => {
  if (!active) return Math.max(0, placement.size);
  const isBottom = placement.placement.startsWith("bottom-");
  const minimum = isBottom
    ? active.definition.constraints.minHeight
    : active.definition.constraints.minWidth;
  const maximum = isBottom
    ? active.definition.constraints.maxHeight
    : active.definition.constraints.maxWidth;
  return Math.min(
    Math.max(Number.isFinite(placement.size) ? placement.size : minimum, minimum),
    maximum ?? Number.POSITIVE_INFINITY,
  );
};

/**
 * Validates fixed placement, workspace, active-panel, and focus invariants.
 *
 * @param layout - Layout snapshot to inspect.
 * @param tools - Active tool definitions and runtime states.
 * @param workspaces - Active central workspace instances.
 * @throws {@link DockLayoutValidationError} When any invariant is violated.
 */
export const validateDockLayout = (
  layout: DockLayoutState,
  tools: readonly ToolLayoutEntry[],
  workspaces: readonly WorkspaceInstanceState[],
): void => {
  const issues: string[] = [];
  const seen = new Set<string>();
  const toolById = new Map(tools.map((entry) => [entry.definition.id, entry]));

  for (const placement of toolPlacements) {
    if (!layout.tools[placement]) {
      issues.push(`placement "${placement}" is missing`);
    }
  }
  for (const [placementId, placement] of Object.entries(layout.tools)) {
    if (placement.placement !== placementId) {
      issues.push(`placement record "${placementId}" has mismatched identity`);
    }
    for (const toolId of placement.toolIds) {
      if (seen.has(toolId)) issues.push(`tool "${toolId}" appears more than once`);
      seen.add(toolId);
      const entry = toolById.get(toolId);
      if (!entry) {
        issues.push(`placement "${placementId}" references unknown tool "${toolId}"`);
        continue;
      }
      if (entry.state.placement !== placementId) {
        issues.push(`tool "${toolId}" runtime placement does not match layout`);
      }
      if (!entry.definition.allowedPlacements.includes(placement.placement)) {
        issues.push(`tool "${toolId}" is in a disallowed placement`);
      }
      if (!entry.state.toolbarVisible) {
        issues.push(`hidden tool "${toolId}" appears in a placement toolbar list`);
      }
    }
    if (placement.activeToolId) {
      const active = toolById.get(placement.activeToolId);
      if (!placement.toolIds.includes(placement.activeToolId) || !active) {
        issues.push(`placement "${placementId}" has an invalid active tool`);
      } else if (!active.state.panelVisible || !active.state.active) {
        issues.push(`placement "${placementId}" active tool is not panel-visible`);
      }
    }
    const active = placement.activeToolId ? toolById.get(placement.activeToolId) : undefined;
    if (normalizedSize(placement, active) !== placement.size) {
      issues.push(`placement "${placementId}" size violates active constraints`);
    }
  }

  for (const entry of tools) {
    if (entry.state.toolbarVisible && !seen.has(entry.definition.id)) {
      issues.push(`visible tool "${entry.definition.id}" is missing from layout`);
    }
  }

  const workspaceIds = new Set(workspaces.map((workspace) => workspace.instanceId));
  if (
    !Number.isFinite(layout.dimensions.leftWidth) ||
    !Number.isFinite(layout.dimensions.rightWidth) ||
    !Number.isFinite(layout.dimensions.bottomHeight) ||
    layout.dimensions.leftWidth < 0 ||
    layout.dimensions.rightWidth < 0 ||
    layout.dimensions.bottomHeight < 0 ||
    !Number.isFinite(layout.dimensions.bottomSplit) ||
    layout.dimensions.bottomSplit < 0 ||
    layout.dimensions.bottomSplit > 1
  ) {
    issues.push("shared Dock dimensions are invalid");
  }
  if (layout.workspace.activeInstanceId && !workspaceIds.has(layout.workspace.activeInstanceId)) {
    issues.push("active workspace instance does not exist");
  }
  if (layout.focused?.type === "tool" && !toolById.has(layout.focused.toolId)) {
    issues.push("focused tool does not exist");
  }
  if (layout.focused?.type === "workspace" && !workspaceIds.has(layout.focused.instanceId)) {
    issues.push("focused workspace instance does not exist");
  }

  if (issues.length > 0) {
    throw new DockLayoutValidationError(Object.freeze(issues));
  }
};

/**
 * Recovers a canonical fixed layout from stale or partially invalid state.
 *
 * @param layout - Potentially stale persisted layout.
 * @param tools - Current active tool definitions and runtime states.
 * @param workspaces - Current active workspace instances.
 * @returns A normalized immutable layout snapshot.
 */
export const normalizeDockLayout = (
  layout: DockLayoutState,
  tools: readonly ToolLayoutEntry[],
  workspaces: readonly WorkspaceInstanceState[],
): DockLayoutState => {
  const placements = createEmptyToolPlacements() as WritableDraft<
    ReturnType<typeof createEmptyToolPlacements>
  >;
  const entryById = new Map(tools.map((entry) => [entry.definition.id, entry]));
  const assigned = new Set<string>();

  for (const placement of Object.values(placements)) {
    const source = layout.tools[placement.placement];
    if (source) {
      placement.size =
        Number.isFinite(source.size) && source.size >= 0 ? source.size : placement.size;
      placement.collapsed = source.collapsed;
    }
  }

  for (const entry of tools) {
    if (!entry.state.toolbarVisible || assigned.has(entry.definition.id)) continue;
    const placement = entry.definition.allowedPlacements.includes(entry.state.placement)
      ? entry.state.placement
      : entry.definition.defaultPlacement;
    placements[placement].toolIds.push(entry.definition.id);
    assigned.add(entry.definition.id);
  }

  for (const placement of Object.values(placements)) {
    placement.toolIds.sort((leftId, rightId) => {
      const left = entryById.get(leftId)!;
      const right = entryById.get(rightId)!;
      return left.state.toolbarOrder - right.state.toolbarOrder || leftId.localeCompare(rightId);
    });
    const active = placement.toolIds
      .map((toolId) => entryById.get(toolId)!)
      .find((entry) => entry.state.panelVisible && entry.state.active);
    placement.activeToolId = active?.definition.id;
    placement.size = normalizedSize(placement, active);
  }

  const workspaceIds = new Set(workspaces.map((workspace) => workspace.instanceId));
  const instanceIds = layout.workspace.instanceIds.filter((id) => workspaceIds.has(id));
  for (const workspace of workspaces) {
    if (!instanceIds.includes(workspace.instanceId)) {
      instanceIds.push(workspace.instanceId);
    }
  }
  const activeInstanceId =
    layout.workspace.activeInstanceId && workspaceIds.has(layout.workspace.activeInstanceId)
      ? layout.workspace.activeInstanceId
      : instanceIds[0];
  const focused =
    layout.focused?.type === "tool" && entryById.has(layout.focused.toolId)
      ? layout.focused
      : layout.focused?.type === "workspace" && workspaceIds.has(layout.focused.instanceId)
        ? layout.focused
        : undefined;

  return Object.freeze({
    tools: placements,
    dimensions: Object.freeze({
      leftWidth:
        Number.isFinite(layout.dimensions.leftWidth) && layout.dimensions.leftWidth >= 0
          ? layout.dimensions.leftWidth
          : 320,
      rightWidth:
        Number.isFinite(layout.dimensions.rightWidth) && layout.dimensions.rightWidth >= 0
          ? layout.dimensions.rightWidth
          : 320,
      bottomHeight:
        Number.isFinite(layout.dimensions.bottomHeight) && layout.dimensions.bottomHeight >= 0
          ? layout.dimensions.bottomHeight
          : 240,
      bottomSplit: Math.min(
        Math.max(
          Number.isFinite(layout.dimensions.bottomSplit) ? layout.dimensions.bottomSplit : 0.5,
          0,
        ),
        1,
      ),
    }),
    workspace: Object.freeze({
      instanceIds: Object.freeze(instanceIds),
      activeInstanceId,
    }),
    focused,
    revision: Math.max(0, layout.revision),
  });
};
