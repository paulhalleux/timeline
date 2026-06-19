import type { ToolPlacement } from "../placements/tool-placement";

/** Thrown when a tool definition contains invalid static constraints. */
export class InvalidToolDefinitionError extends Error {
  /**
   * Creates a definition validation error.
   *
   * @param toolId - Identifier of the invalid tool.
   * @param reason - Human-readable validation failure.
   */
  constructor(
    readonly toolId: string,
    readonly reason: string,
  ) {
    super(`Invalid tool "${toolId}": ${reason}`);
    this.name = "InvalidToolDefinitionError";
  }
}

/** Thrown when a requested placement is outside a tool's allowed placements. */
export class ToolPlacementNotAllowedError extends Error {
  /**
   * Creates a placement validation error.
   *
   * @param toolId - Identifier of the affected tool.
   * @param placement - Rejected target placement.
   */
  constructor(
    readonly toolId: string,
    readonly placement: ToolPlacement,
  ) {
    super(`Tool "${toolId}" cannot be placed at "${placement}"`);
    this.name = "ToolPlacementNotAllowedError";
  }
}
