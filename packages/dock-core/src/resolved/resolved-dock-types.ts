import type { ReadonlyStore } from "@ptl/store";
import type { ResolvedMenuModel } from "@ptl/platform-core";

import type { DockDimensions, DockFocusTarget } from "../layout/dock-layout-types";
import type { ToolPlacement } from "../placements/tool-placement";
import type { ResolvedToolContextMenuItem } from "../toolbars/tool-context-menu";
import type { DockToolbarSide } from "../toolbars/toolbar-model";
import type { AnyToolDefinition } from "../tools/tool-definition";
import type { ToolRuntimeState } from "../tools/tool-runtime-types";
import type { AnyWorkspaceDefinition } from "../workspaces/workspace-definition";
import type { WorkspaceInstanceState } from "../workspaces/workspace-runtime-types";

/** Semantic drag metadata consumed by rendering adapters. */
export interface ResolvedToolDragData {
  readonly toolId: string;
  readonly sourcePlacement: ToolPlacement;
  readonly allowedPlacements: readonly ToolPlacement[];
  readonly movable: boolean;
}

/** Resolved toolbar launcher for one contributed tool. */
export interface ResolvedDockToolButton {
  readonly type: "tool";
  readonly tool: AnyToolDefinition;
  readonly title: string;
  readonly placement: ToolPlacement;
  readonly panelVisible: boolean;
  readonly active: boolean;
  readonly draggable: boolean;
  readonly contextMenu: readonly ResolvedToolContextMenuItem[];
  readonly dragData: ResolvedToolDragData;
}

/** Resolved dotted launcher for hidden tools on one side. */
export interface ResolvedDockHiddenToolsItem {
  readonly type: "hidden-tools";
  readonly side: DockToolbarSide;
  readonly hiddenToolIds: readonly string[];
  readonly menu: ResolvedMenuModel;
}

/** One item rendered in a resolved Dock toolbar group. */
export type ResolvedDockToolbarItem = ResolvedDockToolButton | ResolvedDockHiddenToolsItem;

/** Left or right toolbar split into product top and bottom groups. */
export interface ResolvedDockToolbar {
  readonly side: DockToolbarSide;
  readonly topItems: readonly ResolvedDockToolbarItem[];
  readonly bottomItems: readonly ResolvedDockToolbarItem[];
}

/** Active panel rendered inside one semantic placement. */
export interface ResolvedToolPanel {
  readonly tool: AnyToolDefinition;
  readonly rendererId: string;
  readonly state: ToolRuntimeState;
  readonly contextMenu: readonly ResolvedToolContextMenuItem[];
}

/** Adapter-facing model for one of the six tool placements. */
export interface ResolvedToolPlacement {
  readonly placement: ToolPlacement;
  readonly size: number;
  readonly activeTool?: ResolvedToolPanel;
  readonly availableToolIds: readonly string[];
  readonly minSize: number;
  readonly maxSize?: number;
  readonly resizable: boolean;
  readonly visible: boolean;
  readonly acceptsDrop: boolean;
}

/** Resolved central workspace tab and renderer identity. */
export interface ResolvedWorkspaceTab {
  readonly definition: AnyWorkspaceDefinition;
  readonly instance: WorkspaceInstanceState;
  readonly rendererId: string;
  readonly active: boolean;
  readonly focused: boolean;
}

/** Adapter-facing central workspace area. */
export interface ResolvedWorkspaceArea {
  readonly tabs: readonly ResolvedWorkspaceTab[];
  readonly active?: ResolvedWorkspaceTab;
  readonly focused: boolean;
}

/** Complete immutable model required to render Dock. */
export interface ResolvedDockModel {
  readonly leftToolbar: ResolvedDockToolbar;
  readonly rightToolbar: ResolvedDockToolbar;
  readonly placements: Readonly<Record<ToolPlacement, ResolvedToolPlacement>>;
  readonly workspace: ResolvedWorkspaceArea;
  readonly dimensions: DockDimensions;
  readonly focused?: DockFocusTarget;
}

/** Resolved Dock model service with a stable observable root store. */
export interface ResolvedDockService {
  readonly model: ReadonlyStore<ResolvedDockModel>;
}
