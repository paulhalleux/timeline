import type { ToolPlacement } from "../placements/tool-placement";
import type { ToolDefinition } from "./tool-definition";

/** Canonical presentation state retained while a tool contribution is active. */
export interface ToolPresentationState {
  readonly placement: ToolPlacement;
  readonly toolbarVisible: boolean;
  readonly panelVisible: boolean;
  readonly toolbarOrder: number;
  readonly panelOrder: number;
}

/**
 * Creates the initial presentation state for a contributed tool.
 *
 * @param tool - Tool definition supplying static defaults.
 * @returns A valid visible-toolbar presentation snapshot.
 */
export const createDefaultToolPresentation = (tool: ToolDefinition): ToolPresentationState =>
  Object.freeze({
    placement: tool.defaultPlacement,
    toolbarVisible: true,
    panelVisible: tool.defaultPanelVisible,
    toolbarOrder: tool.toolbarOrder,
    panelOrder: tool.panelOrder,
  });

/**
 * Normalizes presentation state into the valid toggled or hidden forms.
 *
 * @param tool - Definition whose placement constraints apply.
 * @param state - Potentially stale or persisted presentation state.
 * @returns A frozen valid presentation snapshot.
 */
export const normalizeToolPresentation = (
  tool: ToolDefinition,
  state: ToolPresentationState,
): ToolPresentationState =>
  Object.freeze({
    placement: tool.allowedPlacements.includes(state.placement)
      ? state.placement
      : tool.defaultPlacement,
    toolbarVisible: state.toolbarVisible,
    panelVisible: state.toolbarVisible && state.panelVisible,
    toolbarOrder: Number.isFinite(state.toolbarOrder) ? state.toolbarOrder : tool.toolbarOrder,
    panelOrder: Number.isFinite(state.panelOrder) ? state.panelOrder : tool.panelOrder,
  });
