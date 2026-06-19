import type { DockToolCommand } from "../commands/dock-command";
import { toolPlacements, type ToolPlacement } from "../placements/tool-placement";
import type { ToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeState } from "../tools/tool-runtime-types";

/** Resolved command item used by toolbar and panel-header context menus. */
export interface ResolvedToolContextCommand {
  readonly type: "command";
  readonly id: string;
  readonly title: string;
  readonly enabled: boolean;
  readonly checked?: boolean;
  readonly command: DockToolCommand;
}

/** Resolved submenu used by tool context menus. */
export interface ResolvedToolContextSubmenu {
  readonly type: "submenu";
  readonly id: string;
  readonly title: string;
  readonly items: readonly ResolvedToolContextCommand[];
}

/** One framework-neutral tool context-menu entry. */
export type ResolvedToolContextMenuItem = ResolvedToolContextCommand | ResolvedToolContextSubmenu;

const placementTitle = (placement: ToolPlacement): string =>
  placement
    .split("-")
    .map((part) => `${part[0]!.toUpperCase()}${part.slice(1)}`)
    .join(" ");

/**
 * Resolves movement, toggle, and hide commands from one tool's constraints.
 *
 * @param definition - Static tool constraints and metadata.
 * @param state - Current runtime presentation state.
 * @returns Immutable adapter-neutral context menu items.
 */
export const resolveToolContextMenu = (
  definition: ToolDefinition,
  state: ToolRuntimeState,
): readonly ResolvedToolContextMenuItem[] =>
  Object.freeze([
    Object.freeze({
      type: "submenu" as const,
      id: `${definition.id}.move`,
      title: "Move To",
      items: Object.freeze(
        toolPlacements.map((placement) =>
          Object.freeze({
            type: "command" as const,
            id: `${definition.id}.move.${placement}`,
            title: placementTitle(placement),
            enabled:
              definition.constraints.movable && definition.allowedPlacements.includes(placement),
            checked: state.placement === placement,
            command: {
              type: "move-tool" as const,
              tool: definition,
              placement,
            },
          }),
        ),
      ),
    }),
    Object.freeze({
      type: "command" as const,
      id: `${definition.id}.toggle`,
      title: "Toggle Panel",
      enabled: definition.constraints.toggleable,
      checked: state.panelVisible,
      command: {
        type: "toggle-tool" as const,
        tool: definition,
      },
    }),
    Object.freeze({
      type: "command" as const,
      id: `${definition.id}.hide`,
      title: "Hide from Toolbar",
      enabled: definition.constraints.hideable,
      command: {
        type: "hide-tool" as const,
        tool: definition,
      },
    }),
  ]);
