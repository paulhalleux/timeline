import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useStore } from "@ptl/store/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DockFocusTarget, ResolvedDockToolButton, ToolPlacement } from "@ptl/dock-core";
import { dockPlugin } from "@ptl/dock-core";
import { usePlatform } from "@ptl/platform-react";
import { cn } from "@ptl/ui";

import { dockReactPlugin, toolRenderers, workspaceRenderers } from "../plugin/dock-react-plugin";
import type { ToolDragData, ToolDropData } from "../dnd/dock-dnd-types";
import { DockToolbar } from "./dock-toolbar";
import { ToolPlacementView } from "./tool-placement-view";
import { WorkspaceArea } from "./workspace-area";

const placementStyle = (placement: ToolPlacement): { gridColumn: string; gridRow: string } => {
  switch (placement) {
    case "left-top":
      return { gridColumn: "2", gridRow: "1" };
    case "left-bottom":
      return { gridColumn: "2", gridRow: "2" };
    case "right-top":
      return { gridColumn: "4", gridRow: "1" };
    case "right-bottom":
      return { gridColumn: "4", gridRow: "2" };
    case "bottom-left":
    case "bottom-right":
      return { gridColumn: "2 / 5", gridRow: "3" };
  }
};

/** Complete React Dock shell with renderer contributions and dnd-kit. */
export const DockRoot = ({ className }: { readonly className?: string }) => {
  const platform = usePlatform();
  const dock = platform.plugins.get(dockPlugin);
  platform.plugins.get(dockReactPlugin);
  const model = useStore(dock.runtime.resolved);
  const availableToolRenderers = useStore(platform.extensions.select(toolRenderers));
  const availableWorkspaceRenderers = useStore(platform.extensions.select(workspaceRenderers));
  const [activeToolId, setActiveToolId] = useState<string>();
  const elements = useRef(new Map<string, HTMLElement>());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const registerElement = useCallback((target: DockFocusTarget, element: HTMLElement | null) => {
    const key = target.type === "tool" ? `tool:${target.toolId}` : `workspace:${target.instanceId}`;
    if (element) elements.current.set(key, element);
    else elements.current.delete(key);
  }, []);

  useEffect(() => {
    const request = dock.runtime.adapter.request.get();
    if (!request) return;
    const key =
      request.target.type === "tool"
        ? `tool:${request.target.toolId}`
        : `workspace:${request.target.instanceId}`;
    const element = elements.current.get(key);
    if (!element) {
      dock.runtime.adapter.resolveFocusRequest(request.id, {
        success: false,
      });
      return;
    }
    element.focus();
    dock.runtime.adapter.resolveFocusRequest(request.id, { success: true });
  }, [dock.runtime.adapter, model]);

  const toolById = useMemo(() => {
    const entries = [
      ...model.leftToolbar.topItems,
      ...model.leftToolbar.bottomItems,
      ...model.rightToolbar.topItems,
      ...model.rightToolbar.bottomItems,
    ].filter((item): item is ResolvedDockToolButton => item.type === "tool");
    return new Map(entries.map((item) => [item.tool.id, item]));
  }, [model]);

  const handleDragStart = (event: DragStartEvent): void => {
    const data = event.active.data.current as ToolDragData | undefined;
    if (data?.type === "dock-tool") setActiveToolId(data.toolId);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    const active = event.active.data.current as ToolDragData | undefined;
    const target = event.over?.data.current as ToolDropData | undefined;
    setActiveToolId(undefined);
    if (
      active?.type !== "dock-tool" ||
      !target ||
      (target.type !== "dock-placement" && target.type !== "dock-toolbar-index")
    ) {
      return;
    }
    const tool = dock.runtime.toolDefinitions
      .get()
      .find((definition) => definition.id === active.toolId);
    if (!tool || !active.allowedPlacements.includes(target.placement)) return;
    if (active.sourcePlacement === target.placement) {
      void dock.runtime.tools.execute({
        type: "reorder-tool",
        tool,
        placement: target.placement,
        index: target.index ?? active.sourceIndex,
      });
    } else {
      void dock.runtime.tools.execute({
        type: "move-tool",
        tool,
        placement: target.placement,
        index: target.index,
        showPanel: true,
      });
    }
  };

  const activeDragItem = activeToolId ? toolById.get(activeToolId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveToolId(undefined)}
    >
      <div
        className={cn(
          "grid h-full min-h-0 w-full min-w-0 overflow-hidden bg-background text-foreground",
          className,
        )}
        style={{
          gridTemplateColumns: `40px ${model.dimensions.leftWidth}px minmax(0, 1fr) ${model.dimensions.rightWidth}px 40px`,
          gridTemplateRows: `minmax(0, 1fr) minmax(0, 1fr) ${model.dimensions.bottomHeight}px`,
        }}
      >
        <div style={{ gridColumn: 1, gridRow: "1 / 4" }}>
          <DockToolbar model={model.leftToolbar} tools={dock.runtime.tools} platform={platform} />
        </div>
        {(["left-top", "left-bottom", "right-top", "right-bottom"] as const).map((placement) => (
          <div key={placement} style={placementStyle(placement)} className="min-h-0 min-w-0">
            <ToolPlacementView
              model={model.placements[placement]}
              tools={dock.runtime.tools}
              renderers={availableToolRenderers}
              registerElement={registerElement}
            />
          </div>
        ))}
        <div style={{ gridColumn: 3, gridRow: "1 / 3" }} className="min-h-0">
          <WorkspaceArea
            model={model.workspace}
            workspaces={dock.runtime.workspaces}
            renderers={availableWorkspaceRenderers}
            registerElement={registerElement}
          />
        </div>
        <div style={{ gridColumn: 5, gridRow: "1 / 4" }}>
          <DockToolbar model={model.rightToolbar} tools={dock.runtime.tools} platform={platform} />
        </div>
        <div style={{ gridColumn: "2 / 5", gridRow: 3 }} className="grid min-h-0 border-t">
          <div
            className="grid min-h-0"
            style={{
              gridTemplateColumns: `${model.dimensions.bottomSplit * 100}% minmax(0, 1fr)`,
            }}
          >
            {(["bottom-left", "bottom-right"] as const).map((placement) => (
              <ToolPlacementView
                key={placement}
                model={model.placements[placement]}
                tools={dock.runtime.tools}
                renderers={availableToolRenderers}
                registerElement={registerElement}
              />
            ))}
          </div>
        </div>
      </div>
      <DragOverlay>
        {activeDragItem ? (
          <div className="rounded-md border bg-popover px-3 py-2 text-xs font-medium shadow-lg">
            {activeDragItem.title}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
