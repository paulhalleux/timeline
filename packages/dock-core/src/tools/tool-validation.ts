import type { ToolPlacement } from "../placements/tool-placement";
import type { ToolDefinition } from "./tool-definition";
import { ToolCannotMoveError, ToolPlacementNotAllowedError } from "./tool-errors";

/**
 * Validates a requested placement against static tool constraints.
 *
 * @param tool - Tool being moved.
 * @param placement - Requested target placement.
 * @throws {@link ToolCannotMoveError} When the tool is not movable.
 * @throws {@link ToolPlacementNotAllowedError} When the target is disallowed.
 */
export const assertToolCanMoveTo = (tool: ToolDefinition, placement: ToolPlacement): void => {
  if (!tool.constraints.movable) {
    throw new ToolCannotMoveError(tool.id);
  }
  if (!tool.allowedPlacements.includes(placement)) {
    throw new ToolPlacementNotAllowedError(tool.id, placement);
  }
};
