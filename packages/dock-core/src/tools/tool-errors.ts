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

/** Thrown when runtime access targets a tool that is not contributed. */
export class UnknownToolError extends Error {
  constructor(readonly toolId: string) {
    super(`Unknown tool "${toolId}"`);
    this.name = "UnknownToolError";
  }
}

/** Thrown when movement is disabled by a tool definition. */
export class ToolCannotMoveError extends Error {
  constructor(readonly toolId: string) {
    super(`Tool "${toolId}" cannot be moved`);
    this.name = "ToolCannotMoveError";
  }
}

/** Thrown when toolbar hiding is disabled by a tool definition. */
export class ToolCannotHideError extends Error {
  constructor(readonly toolId: string) {
    super(`Tool "${toolId}" cannot be hidden`);
    this.name = "ToolCannotHideError";
  }
}

/** Thrown when panel toggling is disabled by a tool definition. */
export class ToolCannotToggleError extends Error {
  constructor(readonly toolId: string) {
    super(`Tool "${toolId}" cannot be toggled`);
    this.name = "ToolCannotToggleError";
  }
}

/** Thrown when a toolbar reorder index is not a finite integer. */
export class InvalidToolOrderError extends Error {
  constructor(readonly index: number) {
    super(`Invalid tool order index "${index}"`);
    this.name = "InvalidToolOrderError";
  }
}

/** Thrown when a placement resize is not a finite non-negative number. */
export class InvalidPlacementSizeError extends Error {
  constructor(readonly size: number) {
    super(`Invalid placement size "${size}"`);
    this.name = "InvalidPlacementSizeError";
  }
}

/** Thrown when reorder targets a placement that does not contain the tool. */
export class ToolNotInPlacementError extends Error {
  constructor(
    readonly toolId: string,
    readonly placement: ToolPlacement,
  ) {
    super(`Tool "${toolId}" is not in placement "${placement}"`);
    this.name = "ToolNotInPlacementError";
  }
}

/** Thrown when an active tool disables a shared placement resize. */
export class PlacementCannotResizeError extends Error {
  constructor(readonly placement: ToolPlacement) {
    super(`Placement "${placement}" cannot be resized`);
    this.name = "PlacementCannotResizeError";
  }
}
