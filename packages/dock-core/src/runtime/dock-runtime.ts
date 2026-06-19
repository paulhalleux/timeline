import type { ReadonlyStore } from "@ptl/store";

import type { ToolDefinition } from "../tools/tool-definition";
import type { WorkspaceDefinition } from "../workspaces/workspace-definition";

/** Initial dock runtime boundary exposed by the built-in plugin. */
export interface DockRuntime {
  /** Reactive installed tool definitions in stable contribution order. */
  readonly toolDefinitions: ReadonlyStore<readonly ToolDefinition[]>;
  /** Reactive installed workspace definitions in resolved contribution order. */
  readonly workspaceDefinitions: ReadonlyStore<readonly WorkspaceDefinition[]>;
}
