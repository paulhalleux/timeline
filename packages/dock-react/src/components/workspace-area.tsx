import { Tabs, TabsList, TabsTrigger } from "@ptl/ui";
import type { ResolvedWorkspaceArea, WorkspaceRuntimeService } from "@ptl/dock-core";
import type { ReactWorkspaceRenderer } from "../plugin/renderer-types";
import { MissingRenderer } from "./tool-placement-view";

/** Renders central workspace tabs separately from all tool placements. */
export const WorkspaceArea = ({
  model,
  workspaces,
  renderers,
  registerElement,
}: {
  readonly model: ResolvedWorkspaceArea;
  readonly workspaces: WorkspaceRuntimeService;
  readonly renderers: readonly ReactWorkspaceRenderer[];
  readonly registerElement: (
    target: { readonly type: "workspace"; readonly instanceId: string },
    element: HTMLElement | null,
  ) => void;
}) => {
  const active = model.active;
  const renderer = active
    ? renderers.find((candidate) => candidate.workspace === active.definition)
    : undefined;
  const Component = renderer?.component;
  return (
    <main className="flex h-full min-h-0 min-w-0 flex-col bg-background">
      {model.tabs.length > 0 ? (
        <Tabs
          value={active?.instance.instanceId}
          onValueChange={(value) => {
            void workspaces.getInstance(String(value)).show();
          }}
          className="min-h-0 flex-1 gap-0"
        >
          <div className="flex h-8 shrink-0 items-end border-b bg-muted/20 px-2">
            <TabsList className="h-7 rounded-b-none bg-transparent p-0">
              {model.tabs.map((tab) => (
                <TabsTrigger
                  key={tab.instance.instanceId}
                  value={tab.instance.instanceId}
                  className="rounded-b-none"
                >
                  {tab.definition.title}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <div
            ref={(element) => {
              if (active) {
                registerElement(
                  {
                    type: "workspace",
                    instanceId: active.instance.instanceId,
                  },
                  element,
                );
              }
            }}
            tabIndex={-1}
            className="min-h-0 flex-1 overflow-auto"
            onFocusCapture={() => {
              if (active) {
                workspaces.resolveFocusRequest(active.instance.instanceId, true);
              }
            }}
            onBlurCapture={(event) => {
              if (active && !event.currentTarget.contains(event.relatedTarget)) {
                workspaces.reportBlur(active.instance.instanceId);
              }
            }}
          >
            {active ? (
              Component ? (
                <Component workspace={workspaces.getInstance(active.instance.instanceId)} />
              ) : (
                <MissingRenderer kind="workspace" id={active.rendererId} />
              )
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No workspace
              </div>
            )}
          </div>
        </Tabs>
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
          No workspace
        </div>
      )}
    </main>
  );
};
