export { dockPlugin, dockTools, dockWorkspaces, type DockPluginApi } from "./plugin/dock-plugin";
export { isToolPlacement, toolPlacements, type ToolPlacement } from "./placements/tool-placement";
export type { DockRuntime } from "./runtime/dock-runtime";
export {
  resolveToolbarItems,
  toolbarSideForPlacement,
  type DockToolbarSide,
  type ResolvedHiddenToolsMarker,
  type ResolvedToolButton,
  type ResolvedToolbarItem,
  type ToolPresentationEntry,
} from "./toolbars/toolbar-model";
export {
  createTool,
  type ToolConstraints,
  type ToolDefinition,
  type ToolDefinitionOptions,
} from "./tools/tool-definition";
export { InvalidToolDefinitionError, ToolPlacementNotAllowedError } from "./tools/tool-errors";
export {
  createDefaultToolPresentation,
  normalizeToolPresentation,
  type ToolPresentationState,
} from "./tools/tool-presentation";
export { assertToolCanMoveTo } from "./tools/tool-validation";
export {
  createWorkspace,
  type AnyWorkspaceDefinition,
  type WorkspaceFactoryContext,
  type WorkspaceDefinition,
  type WorkspaceDefinitionOptions,
} from "./workspaces/workspace-definition";
export { UnknownWorkspaceError, WorkspaceIsNotSingletonError } from "./workspaces/workspace-errors";
export type {
  SingletonWorkspaceHandle,
  WorkspaceFocusRequest,
  WorkspaceInstanceHandle,
  WorkspaceInstanceState,
  WorkspaceLayoutState,
  WorkspaceRuntimeService,
} from "./workspaces/workspace-runtime-types";
