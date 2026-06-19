import { Ellipsis, GripHorizontal, PanelTop } from "lucide-react";
import { useStore } from "@ptl/store/react";
import type { ActionDefinition } from "@ptl/platform-core";
import { usePlatform } from "@ptl/platform-react";
import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@ptl/ui";
import type { ResolvedToolPanel, ToolHandle } from "@ptl/dock-core";

import type { ReactToolRenderer } from "../plugin/renderer-types";

const HeaderActionButton = ({
  action,
  renderer,
}: {
  readonly action: ActionDefinition<void, unknown>;
  readonly renderer?: ReactToolRenderer;
}) => {
  const platform = usePlatform();
  const state = useStore(platform.actions.getState(action));
  const Icon = renderer?.headerActionIcons?.[action.id] ?? Ellipsis;
  if (!state.visible) return null;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={state.checked ? "secondary" : "ghost"}
            size="icon-xs"
            disabled={!state.enabled}
            aria-label={action.title}
            onClick={() => {
              void platform.actions.execute(action, {
                source: {
                  type: "toolbar",
                  itemId: `dock.header.${action.id}`,
                },
              });
            }}
          >
            <Icon />
          </Button>
        }
      />
      <TooltipContent>{action.title}</TooltipContent>
    </Tooltip>
  );
};

/** Composes a tool title, custom header content, action buttons, and drag affordance. */
export const ToolPanelHeader = ({
  handle,
  panel,
  renderer,
}: {
  readonly handle: ToolHandle<unknown>;
  readonly panel: ResolvedToolPanel;
  readonly renderer?: ReactToolRenderer;
}) => {
  const ToolIcon = renderer?.icon ?? PanelTop;
  const Header = renderer?.header;

  return (
    <header className="flex h-8 shrink-0 items-center gap-2 border-b bg-muted/30 px-2 text-xs font-medium">
      <ToolIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="shrink-0 truncate">{panel.tool.title}</span>
      {Header ? (
        <div className="min-w-0 flex-1 overflow-hidden">
          <Header tool={handle} />
        </div>
      ) : (
        <div className="flex-1" />
      )}
      <div className="flex shrink-0 items-center gap-0.5">
        {panel.tool.headerActions.map((action) => (
          <HeaderActionButton key={action.id} action={action} renderer={renderer} />
        ))}
      </div>
      <GripHorizontal className="size-3.5 shrink-0 text-muted-foreground" />
    </header>
  );
};
