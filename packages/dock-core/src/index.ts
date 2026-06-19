export { dockPlugin, dockTools, dockWorkspaces, type DockPluginApi } from "./plugin/dock-plugin";
export { isToolPlacement, toolPlacements, type ToolPlacement } from "./placements/tool-placement";
export type { DockRuntime } from "./runtime/dock-runtime";
export {
  createTool,
  type ToolConstraints,
  type ToolDefinition,
  type ToolDefinitionOptions,
} from "./tools/tool-definition";
export { InvalidToolDefinitionError, ToolPlacementNotAllowedError } from "./tools/tool-errors";
export {
  createWorkspace,
  type WorkspaceDefinition,
  type WorkspaceDefinitionOptions,
} from "./workspaces/workspace-definition";
