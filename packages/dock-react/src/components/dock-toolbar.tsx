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
  ToolRuntimeService,
} from "@ptl/dock-core";
import type { Platform } from "@ptl/platform-core";

import type { ToolDragData } from "../dnd/dock-dnd-types";
import { ResolvedToolContextMenu } from "./resolved-menu";

const SortableToolButton = ({
  item,
  index,
  tools,
}: {
  readonly item: ResolvedDockToolButton;
  readonly index: number;
  readonly tools: ToolRuntimeService;
}) => {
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
                  <PanelLeft />
                </Button>
              }
            />
          }
        />
        <TooltipContent side="right">{item.title}</TooltipContent>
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
}: {
  readonly items: readonly ResolvedDockToolbarItem[];
  readonly tools: ToolRuntimeService;
  readonly platform: Platform;
}) => {
  const toolItems = items.filter((item): item is ResolvedDockToolButton => item.type === "tool");
  return (
    <SortableContext
      items={toolItems.map((item) => `tool:${item.tool.id}`)}
      strategy={verticalListSortingStrategy}
    >
      {items.map((item, index) =>
        item.type === "tool" ? (
          <SortableToolButton key={item.tool.id} item={item} index={index} tools={tools} />
        ) : (
          <HiddenToolsButton key={`hidden:${item.side}`} item={item} platform={platform} />
        ),
      )}
    </SortableContext>
  );
};

/** Renders one vertical Dock toolbar from the resolved model. */
export const DockToolbar = ({
  model,
  tools,
  platform,
}: {
  readonly model: ResolvedDockToolbar;
  readonly tools: ToolRuntimeService;
  readonly platform: Platform;
}) => (
  <aside
    className={cn(
      "flex min-h-0 w-10 flex-col items-center border-border/70 bg-muted/30 py-1",
      model.side === "left" ? "border-r" : "border-l",
    )}
  >
    <div className="flex flex-col gap-1">
      <ToolbarGroup items={model.topItems} tools={tools} platform={platform} />
    </div>
    <div className="mt-auto flex flex-col gap-1">
      <ToolbarGroup items={model.bottomItems} tools={tools} platform={platform} />
    </div>
  </aside>
);
