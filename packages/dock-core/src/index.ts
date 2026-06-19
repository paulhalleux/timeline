export { dockPlugin, dockTools, dockWorkspaces, type DockPluginApi } from "./plugin/dock-plugin";
export type { ToolActions } from "./actions/tool-actions";
export type {
  DockCommandResult,
  DockToolCommand,
  ResizePlacementResult,
} from "./commands/dock-command";
export {
  activeToolId,
  activeWorkspaceId,
  focusedToolId,
  focusedWorkspaceId,
} from "./focus/dock-focus-context";
export type { DockFocusAdapter, DockFocusRequest } from "./focus/dock-focus-types";
export type {
  DockDimensions,
  DockFocusTarget,
  DockLayoutState,
  ToolPlacementState,
} from "./layout/dock-layout-types";
export {
  DockLayoutValidationError,
  normalizeDockLayout,
  validateDockLayout,
  type ToolLayoutEntry,
} from "./layout/dock-layout-validation";
export {
  hiddenLeftToolsMenu,
  hiddenRightToolsMenu,
  panelsMenu,
  viewMenu,
} from "./menus/dock-menus";
export { isToolPlacement, toolPlacements, type ToolPlacement } from "./placements/tool-placement";
export type { DockRuntime } from "./runtime/dock-runtime";
export type {
  ResolvedDockHiddenToolsItem,
  ResolvedDockModel,
  ResolvedDockService,
  ResolvedDockToolbar,
  ResolvedDockToolbarItem,
  ResolvedDockToolButton,
  ResolvedToolDragData,
  ResolvedToolPanel,
  ResolvedToolPlacement,
  ResolvedWorkspaceArea,
  ResolvedWorkspaceTab,
} from "./resolved/resolved-dock-types";
export {
  resolveToolbarItems,
  toolbarSideForPlacement,
  type DockToolbarSide,
  type DockToolbars,
  type ResolvedHiddenToolsMarker,
  type ResolvedToolButton,
  type ResolvedToolbarItem,
  type ToolPresentationEntry,
} from "./toolbars/toolbar-model";
export {
  resolveToolContextMenu,
  type ResolvedToolContextCommand,
  type ResolvedToolContextMenuItem,
  type ResolvedToolContextSubmenu,
} from "./toolbars/tool-context-menu";
export {
  createTool,
  type AnyToolDefinition,
  type ToolConstraints,
  type ToolContextKeys,
  type ToolDefinition,
  type ToolDefinitionOptions,
} from "./tools/tool-definition";
export {
  InvalidPlacementSizeError,
  InvalidToolDefinitionError,
  InvalidToolOrderError,
  PlacementCannotResizeError,
  ToolCannotHideError,
  ToolCannotMoveError,
  ToolCannotToggleError,
  ToolNotInPlacementError,
  ToolPlacementNotAllowedError,
  UnknownToolError,
} from "./tools/tool-errors";
export {
  createDefaultToolPresentation,
  normalizeToolPresentation,
  type ToolPresentationState,
} from "./tools/tool-presentation";
export { assertToolCanMoveTo } from "./tools/tool-validation";
export type {
  ToolFocusRequest,
  ToolHandle,
  ToolRuntimeService,
  ToolRuntimeState,
} from "./tools/tool-runtime-types";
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
