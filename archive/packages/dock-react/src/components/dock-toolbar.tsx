import { useSortable, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Ellipsis, PanelLeft } from "lucide-react";
import {
  ContextMenu,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  Button,
  cn,
} from "@ptl/ui";
import type {
  ResolvedDockToolbar,
  ResolvedDockToolbarItem,
  ResolvedDockToolButton,
  ToolPlacement,
  ToolRuntimeService,
} from "@ptl/dock-core";
import type { Platform } from "@ptl/platform-core";

import type { ToolDragData } from "../dnd/dock-dnd-types";
import type { ReactToolRenderer } from "../plugin/renderer-types";
import { ResolvedToolContextMenu } from "./resolved-menu";

const SortableToolButton = ({
  item,
  index,
  tools,
  renderers,
}: {
  readonly item: ResolvedDockToolButton;
  readonly index: number;
  readonly tools: ToolRuntimeService;
  readonly renderers: readonly ReactToolRenderer[];
}) => {
  const Icon = renderers.find((renderer) => renderer.tool === item.tool)?.icon ?? PanelLeft;
  const sortable = useSortable({
    id: `tool:${item.tool.id}`,
    data: {
      type: "dock-tool",
      toolId: item.tool.id,
      sourcePlacement: item.placement,
      sourceIndex: index,
      allowedPlacements: item.dragData.allowedPlacements,
    } satisfies ToolDragData,
    disabled: !item.draggable,
  });
  return (
    <ContextMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <ContextMenuTrigger
              render={
                <Button
                  ref={sortable.setNodeRef}
                  variant={item.panelVisible ? "secondary" : "ghost"}
                  size="icon-sm"
                  {...sortable.attributes}
                  {...sortable.listeners}
                  aria-label={item.title}
                  aria-pressed={item.panelVisible}
                  style={{
                    transform: CSS.Transform.toString(sortable.transform),
                    transition: sortable.transition,
                  }}
                  onClick={() => {
                    void tools.execute({
                      type: "toggle-tool",
                      tool: item.tool,
                    });
                  }}
                >
                  <Icon />
                </Button>
              }
            />
          }
        />
        {sortable.isDragging ? null : <TooltipContent side="right">{item.title}</TooltipContent>}
      </Tooltip>
      <ResolvedToolContextMenu
        items={item.contextMenu}
        onCommand={(command) => {
          void tools.execute(command);
        }}
      />
    </ContextMenu>
  );
};

const HiddenToolsButton = ({
  item,
  platform,
}: {
  readonly item: Extract<ResolvedDockToolbarItem, { type: "hidden-tools" }>;
  readonly platform: Platform;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button variant="ghost" size="icon-sm" aria-label="Hidden panels">
          <Ellipsis />
        </Button>
      }
    />
    <DropdownMenuContent side={item.side === "left" ? "right" : "left"}>
      {item.menu.items.map((menuItem) =>
        menuItem.type === "separator" ? null : (
          <DropdownMenuItem
            key={menuItem.id}
            disabled={menuItem.type === "submenu" || ("enabled" in menuItem && !menuItem.enabled)}
            onClick={() => {
              void platform.menus.invoke(menuItem.id);
            }}
          >
            {"title" in menuItem ? menuItem.title : ""}
          </DropdownMenuItem>
        ),
      )}
    </DropdownMenuContent>
  </DropdownMenu>
);

const ToolbarGroup = ({
  items,
  tools,
  platform,
  renderers,
}: {
  readonly items: readonly ResolvedDockToolbarItem[];
  readonly tools: ToolRuntimeService;
  readonly platform: Platform;
  readonly renderers: readonly ReactToolRenderer[];
}) => {
  const toolsByPlacement = new Map<ToolPlacement, ResolvedDockToolButton[]>();
  const nonToolItems: ResolvedDockToolbarItem[] = [];
  for (const item of items) {
    if (item.type !== "tool") {
      nonToolItems.push(item);
      continue;
    }
    const placementItems = toolsByPlacement.get(item.placement) ?? [];
    placementItems.push(item);
    toolsByPlacement.set(item.placement, placementItems);
  }
  return (
    <>
      {[...toolsByPlacement.entries()].map(([placement, placementItems]) => (
        <SortableContext
          key={placement}
          items={placementItems.map((item) => `tool:${item.tool.id}`)}
          strategy={verticalListSortingStrategy}
        >
          {placementItems.map((item, index) => (
            <SortableToolButton
              key={item.tool.id}
              item={item}
              index={index}
              tools={tools}
              renderers={renderers}
            />
          ))}
        </SortableContext>
      ))}
      {nonToolItems.map((item) =>
        item.type === "hidden-tools" ? (
          <HiddenToolsButton key={`hidden:${item.side}`} item={item} platform={platform} />
        ) : null,
      )}
    </>
  );
};

/** Renders one vertical Dock toolbar from the resolved model. */
export const DockToolbar = ({
  model,
  tools,
  platform,
  renderers,
}: {
  readonly model: ResolvedDockToolbar;
  readonly tools: ToolRuntimeService;
  readonly platform: Platform;
  readonly renderers: readonly ReactToolRenderer[];
}) => {
  const sideBottomPlacement = model.side === "left" ? "left-bottom" : "right-bottom";
  const bottomPlacement = model.side === "left" ? "bottom-left" : "bottom-right";
  const sideBottomItems = model.bottomItems.filter(
    (item) => item.type === "tool" && item.placement === sideBottomPlacement,
  );
  const bottomItems = model.bottomItems.filter(
    (item) =>
      item.type === "hidden-tools" || (item.type === "tool" && item.placement === bottomPlacement),
  );

  return (
    <aside
      className={cn(
        "flex h-full min-h-0 w-10 shrink-0 flex-col items-center border-border/70 bg-muted/30 py-1",
        model.side === "left" ? "border-r" : "border-l",
      )}
    >
      <div className="flex flex-col gap-1">
        <ToolbarGroup
          items={model.topItems}
          tools={tools}
          platform={platform}
          renderers={renderers}
        />
        {sideBottomItems.length > 0 ? (
          <>
            <div className="mx-auto my-1 h-px w-6 bg-border" />
            <ToolbarGroup
              items={sideBottomItems}
              tools={tools}
              platform={platform}
              renderers={renderers}
            />
          </>
        ) : null}
      </div>
      <div className="mt-auto flex flex-col gap-1">
        <ToolbarGroup items={bottomItems} tools={tools} platform={platform} renderers={renderers} />
      </div>
    </aside>
  );
};
