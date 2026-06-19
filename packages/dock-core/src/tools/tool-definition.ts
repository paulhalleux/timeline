import type { ToolPlacement } from "../placements/tool-placement";
import { toolPlacements } from "../placements/tool-placement";
import type { ActionDefinition } from "@ptl/platform-core";
import type { DockToolbarSide } from "../toolbars/toolbar-model";
import { createContextKey, type ContextKey } from "@ptl/platform-core";
import { InvalidToolDefinitionError } from "./tool-errors";

/** Static movement, presentation, and sizing constraints for one dock tool. */
export interface ToolConstraints {
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly preferredWidth?: number;
  readonly minHeight?: number;
  readonly maxHeight?: number;
  readonly preferredHeight?: number;
  readonly resizable?: boolean;
  readonly movable?: boolean;
  readonly hideable?: boolean;
  readonly toggleable?: boolean;
}

/** Typed context keys projected for one contributed tool. */
export interface ToolContextKeys {
  readonly panelVisible: ContextKey<boolean>;
  readonly active: ContextKey<boolean>;
  readonly focused: ContextKey<boolean>;
  readonly hidden: ContextKey<boolean>;
  readonly toolbarSide: ContextKey<DockToolbarSide>;
}

/** Authoring options accepted by {@link createTool}. */
export interface ToolDefinitionOptions<TState> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly rendererId?: string;
  readonly defaultPlacement: ToolPlacement;
  readonly allowedPlacements?: readonly ToolPlacement[];
  readonly constraints?: ToolConstraints;
  readonly toolbarOrder?: number;
  readonly panelOrder?: number;
  readonly defaultPanelVisible?: boolean;
  readonly headerActions?: readonly ActionDefinition<void, unknown>[];
  readonly createState?: () => TState;
}

/** Immutable framework-neutral singleton dock tool token. */
export interface ToolDefinition<TState = unknown> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly rendererId: string;
  readonly defaultPlacement: ToolPlacement;
  readonly allowedPlacements: readonly ToolPlacement[];
  readonly constraints: Readonly<Required<Omit<ToolConstraints, "maxWidth" | "maxHeight">>> &
    Pick<ToolConstraints, "maxWidth" | "maxHeight">;
  readonly toolbarOrder: number;
  readonly panelOrder: number;
  readonly defaultPanelVisible: boolean;
  readonly headerActions: readonly ActionDefinition<void, unknown>[];
  readonly context: ToolContextKeys;
  readonly createState: () => TState;
  readonly __state?: TState;
}

/** Any tool definition accepted by runtime registries. */
export type AnyToolDefinition = ToolDefinition<any>;

const validateDimension = (toolId: string, name: string, value: number | undefined): void => {
  if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
    throw new InvalidToolDefinitionError(toolId, `${name} must be a finite non-negative number`);
  }
};

const validateRange = (
  toolId: string,
  axis: "width" | "height",
  minimum: number,
  preferred: number,
  maximum: number | undefined,
): void => {
  if (preferred < minimum) {
    throw new InvalidToolDefinitionError(
      toolId,
      `preferred ${axis} must be greater than or equal to minimum ${axis}`,
    );
  }
  if (maximum !== undefined && (maximum < minimum || preferred > maximum)) {
    throw new InvalidToolDefinitionError(
      toolId,
      `maximum ${axis} must include the minimum and preferred ${axis}`,
    );
  }
};

/**
 * Creates an immutable typed dock tool definition.
 *
 * @typeParam TState - Local state created independently for each platform instance.
 * @param options - Static identity, placement, constraints, and state factory.
 * @returns A frozen framework-neutral tool token.
 */
export const createTool = <TState = undefined>(
  options: ToolDefinitionOptions<TState>,
): ToolDefinition<TState> => {
  if (options.id.length === 0) throw new InvalidToolDefinitionError(options.id, "id is required");
  if (options.title.length === 0) {
    throw new InvalidToolDefinitionError(options.id, "title is required");
  }

  const allowedPlacements = [
    ...new Set(options.allowedPlacements ?? toolPlacements),
  ] as ToolPlacement[];
  if (allowedPlacements.length === 0) {
    throw new InvalidToolDefinitionError(options.id, "at least one placement must be allowed");
  }
  if (!allowedPlacements.includes(options.defaultPlacement)) {
    throw new InvalidToolDefinitionError(
      options.id,
      "default placement must be included in allowed placements",
    );
  }

  const input = options.constraints ?? {};
  for (const [name, value] of Object.entries(input)) {
    if (typeof value === "number") validateDimension(options.id, name, value);
  }
  const minWidth = input.minWidth ?? 0;
  const minHeight = input.minHeight ?? 0;
  const preferredWidth = input.preferredWidth ?? minWidth;
  const preferredHeight = input.preferredHeight ?? minHeight;
  validateRange(options.id, "width", minWidth, preferredWidth, input.maxWidth);
  validateRange(options.id, "height", minHeight, preferredHeight, input.maxHeight);

  const constraints = Object.freeze({
    minWidth,
    maxWidth: input.maxWidth,
    preferredWidth,
    minHeight,
    maxHeight: input.maxHeight,
    preferredHeight,
    resizable: input.resizable ?? true,
    movable: input.movable ?? true,
    hideable: input.hideable ?? true,
    toggleable: input.toggleable ?? true,
  });
  const context: ToolContextKeys = Object.freeze({
    panelVisible: createContextKey({
      id: `${options.id}.panelVisible`,
      defaultValue: false,
    }),
    active: createContextKey({
      id: `${options.id}.active`,
      defaultValue: false,
    }),
    focused: createContextKey({
      id: `${options.id}.focused`,
      defaultValue: false,
    }),
    hidden: createContextKey({
      id: `${options.id}.hidden`,
      defaultValue: false,
    }),
    toolbarSide: createContextKey<DockToolbarSide>({
      id: `${options.id}.toolbarSide`,
      defaultValue:
        options.defaultPlacement === "left-top" ||
        options.defaultPlacement === "left-bottom" ||
        options.defaultPlacement === "bottom-left"
          ? "left"
          : "right",
    }),
  });

  return Object.freeze({
    id: options.id,
    title: options.title,
    description: options.description,
    rendererId: options.rendererId ?? options.id,
    defaultPlacement: options.defaultPlacement,
    allowedPlacements: Object.freeze(allowedPlacements),
    constraints,
    toolbarOrder: options.toolbarOrder ?? 0,
    panelOrder: options.panelOrder ?? 0,
    defaultPanelVisible: options.defaultPanelVisible ?? false,
    headerActions: Object.freeze([...(options.headerActions ?? [])]),
    context,
    createState: options.createState ?? (() => undefined as TState),
  });
};
