import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { dockPlugin } from "../plugin/dock-plugin";
import { createTool } from "./tool-definition";
import {
  PlacementCannotResizeError,
  ToolCannotHideError,
  ToolCannotToggleError,
  ToolNotInPlacementError,
  ToolPlacementNotAllowedError,
} from "./tool-errors";

const timelineTool = createTool({
  id: "timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  allowedPlacements: ["bottom-left", "bottom-right", "right-bottom"],
  toolbarOrder: 10,
  constraints: {
    minWidth: 300,
    maxWidth: 900,
    minHeight: 180,
    maxHeight: 500,
  },
  createState: () => ({ zoom: 1 }),
});

const problemsTool = createTool({
  id: "problems",
  title: "Problems",
  defaultPlacement: "bottom-left",
  toolbarOrder: 20,
});

const fixedTool = createTool({
  id: "fixed",
  title: "Fixed",
  defaultPlacement: "left-top",
  constraints: {
    resizable: false,
    movable: false,
    hideable: false,
    toggleable: false,
  },
});

const toolsPlugin = createPlugin({
  id: "tools.fixture",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, timelineTool);
    extensions.contribute(dock.tools, problemsTool);
    extensions.contribute(dock.tools, fixedTool);
    return { expose: { timelineTool, problemsTool, fixedTool } };
  },
});

describe("tool runtime", () => {
  test("keeps toggled, hidden, active, and local state distinct", async () => {
    const platform = createPlatform({ plugins: [toolsPlugin, dockPlugin] });
    await platform.start();
    const runtime = platform.plugins.get(dockPlugin).runtime.tools;
    const timeline = runtime.get(timelineTool);
    const problems = runtime.get(problemsTool);

    expect(Object.keys(runtime.layout.get().tools)).toHaveLength(6);
    expect(timeline.snapshot.get()).toMatchObject({
      toolbarVisible: true,
      panelVisible: false,
      active: false,
    });

    await timeline.show();
    expect(runtime.toolbars.get().left).toEqual([
      {
        type: "tool",
        toolId: "fixed",
        title: "Fixed",
        placement: "left-top",
        toggled: false,
        active: false,
        order: 0,
      },
      {
        type: "tool",
        toolId: "timeline",
        title: "Timeline",
        placement: "bottom-left",
        toggled: true,
        active: true,
        order: 10,
      },
      {
        type: "tool",
        toolId: "problems",
        title: "Problems",
        placement: "bottom-left",
        toggled: false,
        active: false,
        order: 20,
      },
    ]);
    timeline.updateState((state) => {
      state.zoom = 2;
    });
    await problems.show();
    expect(timeline.snapshot.get()).toMatchObject({
      toolbarVisible: true,
      panelVisible: false,
      active: false,
      state: { zoom: 2 },
    });
    expect(problems.snapshot.get().active).toBe(true);

    await timeline.hide();
    expect(timeline.snapshot.get()).toMatchObject({
      toolbarVisible: false,
      panelVisible: false,
      state: { zoom: 2 },
    });
    expect(runtime.layout.get().tools["bottom-left"].toolIds).not.toContain("timeline");
    expect(runtime.toolbars.get().left.at(-1)).toEqual({
      type: "hidden-tools",
      side: "left",
      hiddenToolIds: ["timeline"],
    });

    await timeline.restore();
    expect(timeline.snapshot.get()).toMatchObject({
      toolbarVisible: true,
      panelVisible: false,
      state: { zoom: 2 },
    });
    await platform.dispose();
  });

  test("moves, reorders, resizes, and notifies atomically through commands", async () => {
    const platform = createPlatform({ plugins: [dockPlugin, toolsPlugin] });
    await platform.start();
    const runtime = platform.plugins.get(dockPlugin).runtime.tools;
    let notifications = 0;
    const subscription = runtime.tools.subscribeNotify(() => {
      notifications += 1;
    });

    const result = await runtime.execute({
      type: "move-tool",
      tool: timelineTool,
      placement: "right-bottom",
      index: 0,
      showPanel: true,
    });
    expect(result).toMatchObject({
      changed: true,
      affectedTools: ["timeline"],
      affectedPlacements: ["bottom-left", "right-bottom"],
    });
    expect(notifications).toBe(1);
    expect(runtime.layout.get().tools["right-bottom"]).toMatchObject({
      toolIds: ["timeline"],
      activeToolId: "timeline",
    });

    const resize = await runtime.execute({
      type: "resize-placement",
      placement: "right-bottom",
      size: 2_000,
    });
    expect(runtime.layout.get().tools["right-bottom"].size).toBe(900);
    expect(runtime.layout.get().tools["right-top"].size).toBe(900);
    expect(resize.resize).toEqual({
      requestedSize: 2_000,
      appliedSize: 900,
      clamped: true,
      placement: "right-bottom",
    });
    await runtime.execute({
      type: "resize-bottom-split",
      ratio: 0.7,
    });
    expect(runtime.layout.get().dimensions.bottomSplit).toBe(0.7);

    await runtime.execute({
      type: "reorder-tool",
      tool: problemsTool,
      placement: "bottom-left",
      index: 0,
    });
    expect(runtime.layout.get().tools["bottom-left"].toolIds[0]).toBe("problems");
    await runtime.execute({
      type: "collapse-placement",
      placement: "right-bottom",
    });
    expect(runtime.layout.get().tools["right-bottom"]).toMatchObject({
      collapsed: true,
      activeToolId: undefined,
    });
    expect(runtime.get(timelineTool).snapshot.get().panelVisible).toBe(false);
    subscription.dispose();
    await platform.dispose();
  });

  test("requests focus before adapter confirmation and rejects constraints", async () => {
    const platform = createPlatform({ plugins: [dockPlugin, toolsPlugin] });
    await platform.start();
    const runtime = platform.plugins.get(dockPlugin).runtime.tools;
    const timeline = runtime.get(timelineTool);

    await timeline.focus();
    expect(timeline.snapshot.get().focused).toBe(false);
    expect(runtime.focusRequest.get()).toEqual({
      toolId: "timeline",
      revision: 1,
    });
    runtime.resolveFocusRequest(timelineTool, true);
    expect(timeline.snapshot.get().focused).toBe(true);
    expect(runtime.layout.get().focused).toEqual({
      type: "tool",
      toolId: "timeline",
    });

    await expect(
      runtime.execute({
        type: "move-tool",
        tool: timelineTool,
        placement: "left-top",
      }),
    ).rejects.toBeInstanceOf(ToolPlacementNotAllowedError);
    await expect(
      runtime.execute({
        type: "reorder-tool",
        tool: timelineTool,
        placement: "right-bottom",
        index: 0,
      }),
    ).rejects.toBeInstanceOf(ToolNotInPlacementError);
    await expect(runtime.get(fixedTool).hide()).rejects.toBeInstanceOf(ToolCannotHideError);
    await expect(runtime.get(fixedTool).toggle()).rejects.toBeInstanceOf(ToolCannotToggleError);
    await runtime.get(fixedTool).show();
    await expect(
      runtime.execute({
        type: "resize-placement",
        placement: "left-bottom",
        size: 500,
      }),
    ).rejects.toBeInstanceOf(PlacementCannotResizeError);
    await platform.dispose();
  });
});
