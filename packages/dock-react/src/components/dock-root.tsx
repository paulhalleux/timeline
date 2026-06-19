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
import { Group, Panel, Separator } from "react-resizable-panels";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DockFocusTarget, ResolvedDockToolButton, ToolPlacement } from "@ptl/dock-core";
import { dockPlugin } from "@ptl/dock-core";
import { usePlatform } from "@ptl/platform-react";
import { cn } from "@ptl/ui";

import { dockReactPlugin, toolRenderers, workspaceRenderers } from "../plugin/dock-react-plugin";
import type { ToolDragData, ToolDropData } from "../dnd/dock-dnd-types";
import { DockToolDragPreview } from "./dock-tool-drag-preview";
import { DockToolbar } from "./dock-toolbar";
import { ToolPlacementView } from "./tool-placement-view";
import { WorkspaceArea } from "./workspace-area";

const ResizeSeparator = ({ orientation }: { readonly orientation: "horizontal" | "vertical" }) => (
  <Separator
    className={cn(
      "relative z-10 bg-border/70 transition-colors hover:bg-primary/60 data-[separator=active]:bg-primary",
      orientation === "horizontal" ? "w-px" : "h-px",
    )}
  />
);

const resizeTargetMinimumSize = { coarse: 24, fine: 8 };

/** Complete React Dock shell with adaptive resizable panel stacks. */
export const DockRoot = ({ className }: { readonly className?: string }) => {
  const platform = usePlatform();
  const dock = platform.plugins.get(dockPlugin);
  platform.plugins.get(dockReactPlugin);
  const model = useStore(dock.runtime.resolved);
  const availableToolRenderers = useStore(platform.extensions.select(toolRenderers));
  const availableWorkspaceRenderers = useStore(platform.extensions.select(workspaceRenderers));
  const [activeToolId, setActiveToolId] = useState<string>();
  const elements = useRef(new Map<string, HTMLElement>());
  const dockGroupElement = useRef<HTMLDivElement>(null);
  const topGroupElement = useRef<HTMLDivElement>(null);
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
      dock.runtime.adapter.resolveFocusRequest(request.id, { success: false });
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

  const renderPlacement = (placement: ToolPlacement) => (
    <ToolPlacementView
      model={model.placements[placement]}
      tools={dock.runtime.tools}
      renderers={availableToolRenderers}
      registerElement={registerElement}
    />
  );

  const renderSideStack = (
    top: "left-top" | "right-top",
    bottom: "left-bottom" | "right-bottom",
  ) => {
    const topVisible = model.placements[top].visible;
    const bottomVisible = model.placements[bottom].visible;
    if (topVisible && bottomVisible) {
      return (
        <Group orientation="vertical" className="h-full">
          <Panel id={top} minSize={120} defaultSize="60%">
            {renderPlacement(top)}
          </Panel>
          <ResizeSeparator orientation="vertical" />
          <Panel id={bottom} minSize={100}>
            {renderPlacement(bottom)}
          </Panel>
        </Group>
      );
    }
    return (
      <div className="h-full min-h-0">
        {topVisible ? renderPlacement(top) : renderPlacement(bottom)}
      </div>
    );
  };

  const bottomLeftVisible = model.placements["bottom-left"].visible;
  const bottomRightVisible = model.placements["bottom-right"].visible;
  const bottomVisible = bottomLeftVisible || bottomRightVisible;
  const leftVisible =
    model.placements["left-top"].visible || model.placements["left-bottom"].visible;
  const rightVisible =
    model.placements["right-top"].visible || model.placements["right-bottom"].visible;

  const handleDragStart = (event: DragStartEvent): void => {
    const data = event.active.data.current as ToolDragData | undefined;
    if (data?.type === "dock-tool") setActiveToolId(data.toolId);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    const active = event.active.data.current as ToolDragData | undefined;
    const over = event.over?.data.current as ToolDragData | ToolDropData | undefined;
    setActiveToolId(undefined);
    if (active?.type !== "dock-tool" || !over) {
      return;
    }
    if (over.type === "dock-tool") {
      if (active.sourcePlacement !== over.sourcePlacement) return;
      const tool = dock.runtime.toolDefinitions
        .get()
        .find((definition) => definition.id === active.toolId);
      if (!tool) return;
      void dock.runtime.tools.execute({
        type: "reorder-tool",
        tool,
        placement: active.sourcePlacement,
        index: over.sourceIndex,
      });
      return;
    }
    const target = over;
    const tool = dock.runtime.toolDefinitions
      .get()
      .find((definition) => definition.id === active.toolId);
    if (!tool || !active.allowedPlacements.includes(target.placement)) return;
    void dock.runtime.tools.execute(
      active.sourcePlacement === target.placement
        ? {
            type: "reorder-tool",
            tool,
            placement: target.placement,
            index: target.index ?? active.sourceIndex,
          }
        : {
            type: "move-tool",
            tool,
            placement: target.placement,
            index: target.index,
            showPanel: true,
          },
    );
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
          "flex h-full min-h-0 w-full min-w-0 overflow-hidden bg-background text-foreground",
          className,
        )}
      >
        <DockToolbar
          model={model.leftToolbar}
          tools={dock.runtime.tools}
          platform={platform}
          renderers={availableToolRenderers}
        />
        <Group
          orientation="vertical"
          className="min-h-0 min-w-0 flex-1"
          elementRef={dockGroupElement}
          resizeTargetMinimumSize={resizeTargetMinimumSize}
          onLayoutChanged={(layout) => {
            const percentage = layout["dock-bottom"];
            if (percentage === undefined || !dockGroupElement.current) return;
            void dock.runtime.tools.execute({
              type: "resize-placement",
              placement: "bottom-left",
              size: (dockGroupElement.current.clientHeight * percentage) / 100,
            });
          }}
        >
          <Panel id="dock-top" minSize={220}>
            <Group
              orientation="horizontal"
              className="h-full"
              elementRef={topGroupElement}
              resizeTargetMinimumSize={resizeTargetMinimumSize}
              onLayoutChanged={(layout) => {
                if (!topGroupElement.current) return;
                const groupWidth = topGroupElement.current.clientWidth;
                const leftPercentage = layout["dock-left"];
                const rightPercentage = layout["dock-right"];
                if (leftPercentage !== undefined) {
                  void dock.runtime.tools.execute({
                    type: "resize-placement",
                    placement: "left-top",
                    size: (groupWidth * leftPercentage) / 100,
                  });
                }
                if (rightPercentage !== undefined) {
                  void dock.runtime.tools.execute({
                    type: "resize-placement",
                    placement: "right-top",
                    size: (groupWidth * rightPercentage) / 100,
                  });
                }
              }}
            >
              {leftVisible ? (
                <>
                  <Panel
                    id="dock-left"
                    defaultSize={model.dimensions.leftWidth}
                    minSize={180}
                    maxSize={560}
                    groupResizeBehavior="preserve-pixel-size"
                  >
                    {renderSideStack("left-top", "left-bottom")}
                  </Panel>
                  <ResizeSeparator orientation="horizontal" />
                </>
              ) : null}
              <Panel id="dock-workspace" minSize={320}>
                <WorkspaceArea
                  model={model.workspace}
                  workspaces={dock.runtime.workspaces}
                  renderers={availableWorkspaceRenderers}
                  registerElement={registerElement}
                />
              </Panel>
              {rightVisible ? (
                <>
                  <ResizeSeparator orientation="horizontal" />
                  <Panel
                    id="dock-right"
                    defaultSize={model.dimensions.rightWidth}
                    minSize={200}
                    maxSize={600}
                    groupResizeBehavior="preserve-pixel-size"
                  >
                    {renderSideStack("right-top", "right-bottom")}
                  </Panel>
                </>
              ) : null}
            </Group>
          </Panel>
          {bottomVisible ? (
            <>
              <ResizeSeparator orientation="vertical" />
              <Panel
                id="dock-bottom"
                defaultSize={model.dimensions.bottomHeight}
                minSize={120}
                maxSize={560}
                groupResizeBehavior="preserve-pixel-size"
              >
                {bottomLeftVisible && bottomRightVisible ? (
                  <Group
                    orientation="horizontal"
                    className="h-full"
                    resizeTargetMinimumSize={resizeTargetMinimumSize}
                    onLayoutChanged={(layout) => {
                      const leftPercentage = layout["bottom-left"];
                      if (leftPercentage === undefined) return;
                      void dock.runtime.tools.execute({
                        type: "resize-bottom-split",
                        ratio: leftPercentage / 100,
                      });
                    }}
                  >
                    <Panel
                      id="bottom-left"
                      minSize={180}
                      defaultSize={`${model.dimensions.bottomSplit * 100}%`}
                    >
                      {renderPlacement("bottom-left")}
                    </Panel>
                    <ResizeSeparator orientation="horizontal" />
                    <Panel id="bottom-right" minSize={140}>
                      {renderPlacement("bottom-right")}
                    </Panel>
                  </Group>
                ) : bottomLeftVisible ? (
                  renderPlacement("bottom-left")
                ) : (
                  renderPlacement("bottom-right")
                )}
              </Panel>
            </>
          ) : null}
        </Group>
        <DockToolbar
          model={model.rightToolbar}
          tools={dock.runtime.tools}
          platform={platform}
          renderers={availableToolRenderers}
        />
      </div>
      <DragOverlay>
        {activeDragItem ? (
          <DockToolDragPreview item={activeDragItem} renderers={availableToolRenderers} />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
