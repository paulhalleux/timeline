import type { ReadonlyStore } from "@ptl/store";

import type { DockFocusAdapter } from "../focus/dock-focus-types";
import type { ResolvedDockModel } from "../resolved/resolved-dock-types";
import type { ToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeService } from "../tools/tool-runtime-types";
import type { AnyWorkspaceDefinition } from "../workspaces/workspace-definition";
import type { WorkspaceRuntimeService } from "../workspaces/workspace-runtime-types";

/** Initial dock runtime boundary exposed by the built-in plugin. */
export interface DockRuntime {
  /** Reactive installed tool definitions in stable contribution order. */
  readonly toolDefinitions: ReadonlyStore<readonly ToolDefinition[]>;
  /** Reactive installed workspace definitions in resolved contribution order. */
  readonly workspaceDefinitions: ReadonlyStore<readonly AnyWorkspaceDefinition[]>;
  /** Tool lifecycle, fixed layout, and validated command capability. */
  readonly tools: ToolRuntimeService;
  /** Central workspace instance lifecycle and focus capability. */
  readonly workspaces: WorkspaceRuntimeService;
  /** Adapter bridge for real focus confirmation and focus reports. */
  readonly adapter: DockFocusAdapter;
  /** Complete immutable model consumed by rendering adapters. */
  readonly resolved: ReadonlyStore<ResolvedDockModel>;
}
