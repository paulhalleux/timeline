import type { ToolPlacement } from "../placements/tool-placement";
import { toolPlacements } from "../placements/tool-placement";
import type { ToolPlacementState } from "./dock-layout-types";

const defaultPlacementSize = (placement: ToolPlacement): number =>
  placement.startsWith("bottom-") ? 240 : 320;

/**
 * Creates all six logical tool placements.
 *
 * @returns A complete fixed placement record with no contributed tools.
 */
export const createEmptyToolPlacements = (): Record<ToolPlacement, ToolPlacementState> =>
  Object.fromEntries(
    toolPlacements.map((placement) => [
      placement,
      {
        placement,
        toolIds: [],
        size: defaultPlacementSize(placement),
        collapsed: false,
      },
    ]),
  ) as unknown as Record<ToolPlacement, ToolPlacementState>;
