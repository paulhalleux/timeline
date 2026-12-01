import { PanelLeft } from "lucide-react";
import type { ResolvedDockToolButton } from "@ptl/dock-core";

import type { ReactToolRenderer } from "../plugin/renderer-types";

/** Compact bounded preview rendered while dragging a Dock toolbar item. */
export const DockToolDragPreview = ({
  item,
  renderers,
}: {
  readonly item: ResolvedDockToolButton;
  readonly renderers: readonly ReactToolRenderer[];
}) => {
  const Icon = renderers.find((renderer) => renderer.tool === item.tool)?.icon ?? PanelLeft;

  return (
    <div className="flex h-9 w-fit max-w-56 min-w-0 items-center gap-2 overflow-hidden rounded-md border bg-popover px-2.5 text-xs font-medium shadow-lg">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{item.title}</span>
    </div>
  );
};
