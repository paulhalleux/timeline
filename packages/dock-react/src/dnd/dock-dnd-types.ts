import type { ToolPlacement } from "@ptl/dock-core";

/** Adapter-local dnd-kit payload for a dragged Dock tool. */
export interface ToolDragData {
  readonly type: "dock-tool";
  readonly toolId: string;
  readonly sourcePlacement: ToolPlacement;
  readonly sourceIndex: number;
  readonly allowedPlacements: readonly ToolPlacement[];
}

/** Adapter-local dnd-kit payload for a semantic drop target. */
export interface ToolDropData {
  readonly type: "dock-placement" | "dock-toolbar-index";
  readonly placement: ToolPlacement;
  readonly index?: number;
}
