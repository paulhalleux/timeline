import type { ToolPlacement } from "../placements/tool-placement";
import type { WorkspaceLayoutState } from "../workspaces/workspace-runtime-types";

/** Canonical state for one of the six fixed tool placements. */
export interface ToolPlacementState {
  readonly placement: ToolPlacement;
  readonly toolIds: readonly string[];
  readonly activeToolId?: string;
  readonly size: number;
  readonly collapsed: boolean;
}

/** Shared dimensions matching the fixed Dock product geometry. */
export interface DockDimensions {
  readonly leftWidth: number;
  readonly rightWidth: number;
  readonly bottomHeight: number;
  readonly bottomSplit: number;
}

/** Current logical Dock focus target. */
export type DockFocusTarget =
  | { readonly type: "tool"; readonly toolId: string }
  | { readonly type: "workspace"; readonly instanceId: string };

/** Canonical fixed-placement layout plus separate central workspace layout. */
export interface DockLayoutState {
  readonly tools: Readonly<Record<ToolPlacement, ToolPlacementState>>;
  readonly workspace: WorkspaceLayoutState;
  readonly dimensions: DockDimensions;
  readonly focused?: DockFocusTarget;
  readonly revision: number;
}
