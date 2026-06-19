import type { ComponentType } from "react";
import type { ActionDefinition } from "@ptl/platform-core";
import type {
  ToolDefinition,
  ToolHandle,
  WorkspaceDefinition,
  WorkspaceInstanceHandle,
} from "@ptl/dock-core";

/** React component contribution for one typed tool definition. */
export interface ReactToolRenderer<TState = unknown> {
  readonly tool: ToolDefinition<TState>;
  readonly component: ComponentType<{ readonly tool: ToolHandle<TState> }>;
  readonly icon?: ComponentType<{ readonly className?: string }>;
  readonly header?: ComponentType<{ readonly tool: ToolHandle<TState> }>;
  readonly headerActionIcons?: Readonly<
    Record<string, ComponentType<{ readonly className?: string }>>
  >;
}

/** Void action supported by compact panel-header buttons. */
export type ToolHeaderAction = ActionDefinition<void, unknown>;

/** React component contribution for one typed workspace definition. */
export interface ReactWorkspaceRenderer<TState = unknown> {
  readonly workspace: WorkspaceDefinition<TState, any>;
  readonly component: ComponentType<{
    readonly workspace: WorkspaceInstanceHandle<TState>;
  }>;
}
