import type { ReadonlyStore } from "@ptl/store";
import type { WritableDraft } from "immer";

import type { DockCommandResult, DockToolCommand } from "../commands/dock-command";
import type { DockLayoutState } from "../layout/dock-layout-types";
import type { ToolPlacement } from "../placements/tool-placement";
import type { DockToolbars } from "../toolbars/toolbar-model";
import type { ResolvedToolContextMenuItem } from "../toolbars/tool-context-menu";
import type { ToolActions } from "../actions/tool-actions";
import type { AnyToolDefinition, ToolDefinition } from "./tool-definition";

/** Complete runtime state for one contributed singleton tool. */
export interface ToolRuntimeState<TState = unknown> {
  readonly toolId: string;
  readonly placement: ToolPlacement;
  readonly toolbarVisible: boolean;
  readonly panelVisible: boolean;
  readonly active: boolean;
  readonly focused: boolean;
  readonly toolbarOrder: number;
  readonly panelOrder: number;
  readonly state: TState;
}

/** Adapter focus request emitted after a tool is shown and activated. */
export interface ToolFocusRequest {
  readonly toolId: string;
  readonly revision: number;
}

/** Typed runtime handle for one contributed tool. */
export interface ToolHandle<TState> {
  readonly definition: ToolDefinition<TState>;
  readonly actions: ToolActions;
  readonly snapshot: ReadonlyStore<ToolRuntimeState<TState>>;
  readonly state: ReadonlyStore<TState>;
  updateState(updater: (draft: WritableDraft<TState>) => void): void;
  show(): Promise<DockCommandResult>;
  toggle(): Promise<DockCommandResult>;
  hide(): Promise<DockCommandResult>;
  restore(): Promise<DockCommandResult>;
  focus(): Promise<DockCommandResult>;
  move(placement: ToolPlacement): Promise<DockCommandResult>;
}

/** Runtime capability for tools, layout, commands, and adapter focus. */
export interface ToolRuntimeService {
  readonly tools: ReadonlyStore<readonly ToolRuntimeState[]>;
  readonly layout: ReadonlyStore<DockLayoutState>;
  readonly toolbars: ReadonlyStore<DockToolbars>;
  readonly focusRequest: ReadonlyStore<ToolFocusRequest | undefined>;
  get<TState>(definition: ToolDefinition<TState>): ToolHandle<TState>;
  getActions(definition: AnyToolDefinition): ToolActions;
  getContextMenu(definition: AnyToolDefinition): readonly ResolvedToolContextMenuItem[];
  execute(command: DockToolCommand): Promise<DockCommandResult>;
  resolveFocusRequest(tool: AnyToolDefinition, success: boolean): void;
  reportBlur(tool: AnyToolDefinition): void;
}
