/** Stable semantic slots available to singleton dock tools. */
export const toolPlacements = [
  "left-top",
  "left-bottom",
  "right-top",
  "right-bottom",
  "bottom-left",
  "bottom-right",
] as const;

/** One of the six fixed dock tool placements. */
export type ToolPlacement = (typeof toolPlacements)[number];

/**
 * Checks whether a value is a supported dock placement.
 *
 * @param value - Value to inspect.
 * @returns Whether the value is one of the six fixed placements.
 */
export const isToolPlacement = (value: unknown): value is ToolPlacement =>
  typeof value === "string" && toolPlacements.includes(value as ToolPlacement);
