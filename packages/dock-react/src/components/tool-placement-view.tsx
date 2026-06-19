import { useDroppable } from "@dnd-kit/core";
import { GripHorizontal, PanelTop } from "lucide-react";
import { ContextMenu, ContextMenuTrigger, cn } from "@ptl/ui";
import type { ResolvedToolPlacement, ToolHandle, ToolRuntimeService } from "@ptl/dock-core";
import type { ReactToolRenderer } from "../plugin/renderer-types";
import type { ToolDropData } from "../dnd/dock-dnd-types";
import { ResolvedToolContextMenu } from "./resolved-menu";

/** Renders one explicit semantic placement and its active panel. */
export const ToolPlacementView = ({
  model,
  tools,
  renderers,
  registerElement,
}: {
  readonly model: ResolvedToolPlacement;
  readonly tools: ToolRuntimeService;
  readonly renderers: readonly ReactToolRenderer[];
  readonly registerElement: (
    target: { readonly type: "tool"; readonly toolId: string },
    element: HTMLElement | null,
  ) => void;
}) => {
  const droppable = useDroppable({
    id: `placement:${model.placement}`,
    data: {
      type: "dock-placement",
      placement: model.placement,
    } satisfies ToolDropData,
    disabled: !model.acceptsDrop,
  });
  const panel = model.activeTool;
  if (!panel) {
    return (
      <div
        ref={droppable.setNodeRef}
        className={cn("min-h-0 border-border/70", droppable.isOver && "bg-accent/40")}
      />
    );
  }
  const renderer = renderers.find((candidate) => candidate.tool === panel.tool);
  const Component = renderer?.component;
  const Icon = renderer?.icon ?? PanelTop;
  const handle = tools.get(panel.tool) as ToolHandle<unknown>;
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <section
            ref={(element) => {
              droppable.setNodeRef(element);
              registerElement({ type: "tool", toolId: panel.tool.id }, element);
            }}
            tabIndex={-1}
            className={cn(
              "flex h-full min-h-0 flex-col overflow-hidden border-border/70 bg-background",
              droppable.isOver && "ring-2 ring-inset ring-primary/40",
            )}
            onFocusCapture={() => tools.resolveFocusRequest(panel.tool, true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                tools.reportBlur(panel.tool);
              }
            }}
          >
            <header className="flex h-8 shrink-0 items-center gap-2 border-b bg-muted/30 px-2 text-xs font-medium">
              <Icon className="size-3.5 text-muted-foreground" />
              <span className="truncate">{panel.tool.title}</span>
              <GripHorizontal className="ml-auto size-3.5 text-muted-foreground" />
            </header>
            <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
              {Component ? (
                <Component tool={handle} />
              ) : (
                <MissingRenderer kind="tool" id={panel.tool.rendererId} />
              )}
            </div>
          </section>
        }
      />
      <ResolvedToolContextMenu
        items={panel.contextMenu}
        onCommand={(command) => {
          void tools.execute(command);
        }}
      />
    </ContextMenu>
  );
};

const MissingRenderer = ({
  kind,
  id,
}: {
  readonly kind: "tool" | "workspace";
  readonly id: string;
}) => (
  <div className="flex h-full min-h-24 items-center justify-center p-4 text-center text-xs text-muted-foreground">
    Missing {kind} renderer: {id}
  </div>
);

export { MissingRenderer };
