import type { ToolPlacement } from "../placements/tool-placement";
import type { ToolDefinition } from "../tools/tool-definition";
import type { ToolPresentationState } from "../tools/tool-presentation";

/** Stable visual side hosting tool launchers. */
export type DockToolbarSide = "left" | "right";

/** Resolved launcher for one visible tool. */
export interface ResolvedToolButton {
  readonly type: "tool";
  readonly toolId: string;
  readonly title: string;
  readonly placement: ToolPlacement;
  readonly toggled: boolean;
  readonly active: boolean;
  readonly order: number;
}

/** Derived dotted marker exposing tools hidden from one toolbar side. */
export interface ResolvedHiddenToolsMarker {
  readonly type: "hidden-tools";
  readonly side: DockToolbarSide;
  readonly hiddenToolIds: readonly string[];
}

/** One adapter-facing toolbar item. */
export type ResolvedToolbarItem = ResolvedToolButton | ResolvedHiddenToolsMarker;

/** Tool definition paired with its current presentation state. */
export interface ToolPresentationEntry {
  readonly definition: ToolDefinition;
  readonly presentation: ToolPresentationState;
  readonly active?: boolean;
}

/** Complete resolved launcher model for both toolbar sides. */
export interface DockToolbars {
  readonly left: readonly ResolvedToolbarItem[];
  readonly right: readonly ResolvedToolbarItem[];
}

/**
 * Maps one of the six semantic placements to its launcher toolbar.
 *
 * @param placement - Fixed tool placement.
 * @returns Left or right toolbar side.
 */
export const toolbarSideForPlacement = (placement: ToolPlacement): DockToolbarSide => {
  switch (placement) {
    case "left-top":
    case "left-bottom":
    case "bottom-left":
      return "left";
    case "right-top":
    case "right-bottom":
    case "bottom-right":
      return "right";
  }
};

/**
 * Derives visible tool buttons and at most one hidden marker for a toolbar.
 *
 * @param side - Toolbar side to resolve.
 * @param tools - Installed definitions paired with presentation state.
 * @returns Frozen toolbar items sorted by user/default toolbar order.
 */
export const resolveToolbarItems = (
  side: DockToolbarSide,
  tools: readonly ToolPresentationEntry[],
): readonly ResolvedToolbarItem[] => {
  const relevant = tools.filter(
    ({ presentation }) => toolbarSideForPlacement(presentation.placement) === side,
  );
  const visible = relevant
    .filter(({ presentation }) => presentation.toolbarVisible)
    .sort(
      (left, right) =>
        left.presentation.toolbarOrder - right.presentation.toolbarOrder ||
        left.definition.id.localeCompare(right.definition.id),
    )
    .map(({ definition, presentation, active }) =>
      Object.freeze({
        type: "tool" as const,
        toolId: definition.id,
        title: definition.title,
        placement: presentation.placement,
        toggled: presentation.panelVisible,
        active: active ?? false,
        order: presentation.toolbarOrder,
      }),
    );
  const hiddenToolIds = relevant
    .filter(({ presentation }) => !presentation.toolbarVisible)
    .sort(
      (left, right) =>
        left.presentation.toolbarOrder - right.presentation.toolbarOrder ||
        left.definition.id.localeCompare(right.definition.id),
    )
    .map(({ definition }) => definition.id);

  return Object.freeze([
    ...visible,
    ...(hiddenToolIds.length === 0
      ? []
      : [
          Object.freeze({
            type: "hidden-tools" as const,
            side,
            hiddenToolIds: Object.freeze(hiddenToolIds),
          }),
        ]),
  ]);
};
