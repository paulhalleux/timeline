import type { ResolvedToolContextMenuItem } from "@ptl/dock-core";
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@ptl/ui";

/** Renders adapter-neutral Dock context commands with shared execution. */
export const ResolvedToolContextMenu = ({
  items,
  onCommand,
}: {
  readonly items: readonly ResolvedToolContextMenuItem[];
  readonly onCommand: (
    command: Extract<ResolvedToolContextMenuItem, { type: "command" }>["command"],
  ) => void;
}) => (
  <ContextMenuContent>
    {items.map((item) =>
      item.type === "submenu" ? (
        <ContextMenuSub key={item.id}>
          <ContextMenuSubTrigger>{item.title}</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            {item.items.map((child) => (
              <ContextMenuItem
                key={child.id}
                disabled={!child.enabled}
                onClick={() => onCommand(child.command)}
              >
                {child.title}
                {child.checked ? <span className="ml-auto">✓</span> : null}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
      ) : (
        <ContextMenuItem
          key={item.id}
          disabled={!item.enabled}
          onClick={() => onCommand(item.command)}
        >
          {item.title}
          {item.checked ? <span className="ml-auto">✓</span> : null}
        </ContextMenuItem>
      ),
    )}
  </ContextMenuContent>
);
