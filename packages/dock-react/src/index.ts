export { DockRoot } from "./components/dock-root";
export { dockReactPlugin, toolRenderers, workspaceRenderers } from "./plugin/dock-react-plugin";
export type {
  ReactToolRenderer,
  ReactWorkspaceRenderer,
  ToolHeaderAction,
} from "./plugin/renderer-types";
export type { ToolDragData, ToolDropData } from "./dnd/dock-dnd-types";
