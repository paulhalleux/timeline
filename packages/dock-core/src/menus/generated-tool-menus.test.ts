import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { dockPlugin } from "../plugin/dock-plugin";
import { createTool } from "../tools/tool-definition";

const timelineTool = createTool({
  id: "timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
});

const timelinePlugin = createPlugin({
  id: "timeline.fixture",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, timelineTool);
    return { expose: { timelineTool } };
  },
});

describe("generated tool actions and menus", () => {
  test("keeps every tool in Panels and restores hidden tools by side", async () => {
    const platform = createPlatform({
      plugins: [timelinePlugin, dockPlugin],
    });
    await platform.start();
    const dock = platform.plugins.get(dockPlugin);
    const timeline = dock.runtime.tools.get(timelineTool);

    expect(timeline.actions).toMatchObject({
      show: { id: "timeline.show" },
      toggle: { id: "timeline.toggle" },
      hide: { id: "timeline.hide" },
      restore: { id: "timeline.restore" },
      focus: { id: "timeline.focus" },
      move: { id: "timeline.move" },
    });
    expect(platform.menus.select(dock.menus.panels).get().items).toMatchObject([
      {
        id: "view.panels.timeline",
        title: "Timeline",
        checked: false,
      },
    ]);

    await platform.menus.invoke("view.panels.timeline");
    expect(timeline.snapshot.get().panelVisible).toBe(true);
    expect(platform.context.get(timelineTool.context.panelVisible)).toBe(true);
    expect(platform.actions.getState(timeline.actions.toggle).get().checked).toBe(true);
    expect(platform.menus.select(dock.menus.panels).get().items[0]).toMatchObject({
      checked: true,
    });

    await timeline.hide();
    expect(platform.menus.select(dock.menus.panels).get().items).toHaveLength(1);
    expect(platform.menus.select(dock.menus.hiddenLeft).get().items).toMatchObject([
      { id: "dock.hidden.left.timeline", title: "Timeline" },
    ]);
    await platform.menus.invoke("dock.hidden.left.timeline");
    expect(timeline.snapshot.get()).toMatchObject({
      toolbarVisible: true,
      panelVisible: true,
    });

    await timeline.move("right-top");
    await timeline.hide();
    expect(platform.menus.select(dock.menus.hiddenLeft).get().items).toHaveLength(0);
    expect(platform.menus.select(dock.menus.hiddenRight).get().items).toMatchObject([
      { id: "dock.hidden.right.timeline", title: "Timeline" },
    ]);
    await platform.dispose();
  });
});
