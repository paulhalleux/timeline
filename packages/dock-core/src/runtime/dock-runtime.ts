import type { ReadonlyStore } from "@ptl/store";

import type { ToolDefinition } from "../tools/tool-definition";
import type { AnyWorkspaceDefinition } from "../workspaces/workspace-definition";
import type { WorkspaceRuntimeService } from "../workspaces/workspace-runtime-types";

/** Initial dock runtime boundary exposed by the built-in plugin. */
export interface DockRuntime {
  /** Reactive installed tool definitions in stable contribution order. */
  readonly toolDefinitions: ReadonlyStore<readonly ToolDefinition[]>;
  /** Reactive installed workspace definitions in resolved contribution order. */
  readonly workspaceDefinitions: ReadonlyStore<readonly AnyWorkspaceDefinition[]>;
  /** Central workspace instance lifecycle and focus capability. */
  readonly workspaces: WorkspaceRuntimeService;
}
