import type { ToolPlacement } from "../placements/tool-placement";
import type { AnyToolDefinition } from "../tools/tool-definition";

/** Validated command shared by every Dock interaction surface. */
export type DockToolCommand =
  | { readonly type: "show-tool"; readonly tool: AnyToolDefinition }
  | { readonly type: "toggle-tool"; readonly tool: AnyToolDefinition }
  | { readonly type: "hide-tool"; readonly tool: AnyToolDefinition }
  | { readonly type: "restore-tool"; readonly tool: AnyToolDefinition }
  | { readonly type: "focus-tool"; readonly tool: AnyToolDefinition }
  | {
      readonly type: "move-tool";
      readonly tool: AnyToolDefinition;
      readonly placement: ToolPlacement;
      readonly index?: number;
      readonly showPanel?: boolean;
    }
  | {
      readonly type: "reorder-tool";
      readonly tool: AnyToolDefinition;
      readonly placement: ToolPlacement;
      readonly index: number;
    }
  | {
      readonly type: "resize-placement";
      readonly placement: ToolPlacement;
      readonly size: number;
    }
  | {
      readonly type: "resize-bottom-split";
      readonly ratio: number;
    }
  | {
      readonly type: "collapse-placement";
      readonly placement: ToolPlacement;
    };

/** Applied result for a shared-dimension resize command. */
export interface ResizePlacementResult {
  readonly requestedSize: number;
  readonly appliedSize: number;
  readonly clamped: boolean;
  readonly placement: ToolPlacement;
}

/** Summary of one committed Dock command. */
export interface DockCommandResult {
  readonly changed: boolean;
  readonly revision: number;
  readonly affectedTools: readonly string[];
  readonly affectedPlacements: readonly ToolPlacement[];
  readonly resize?: ResizePlacementResult;
}
