import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { createTool } from "../tools/tool-definition";
import { createWorkspace } from "../workspaces/workspace-definition";
import { dockPlugin } from "./dock-plugin";

const timelineTool = createTool({
  id: "subtitle.timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
});

const playerWorkspace = createWorkspace({
  id: "subtitle.player",
  title: "Player",
  defaultOrder: 10,
});

const featurePlugin = createPlugin({
  id: "fixture.feature",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, timelineTool);
    extensions.contribute(dock.workspaces, playerWorkspace);
    return { expose: { tool: timelineTool, workspace: playerWorkspace } };
  },
});

describe("dock plugin", () => {
  test("exposes typed tool and workspace contribution models", async () => {
    const platform = createPlatform({
      plugins: [featurePlugin, dockPlugin],
    });

    await platform.start();
    const dock = platform.plugins.get(dockPlugin);

    expect(dock.runtime.toolDefinitions.get()).toEqual([timelineTool]);
    expect(dock.runtime.workspaceDefinitions.get()).toEqual([playerWorkspace]);
    await platform.dispose();
  });

  test("isolates contribution models between platform instances", async () => {
    const populated = createPlatform({ plugins: [dockPlugin, featurePlugin] });
    const empty = createPlatform({ plugins: [dockPlugin] });
    await Promise.all([populated.start(), empty.start()]);

    expect(populated.plugins.get(dockPlugin).runtime.toolDefinitions.get()).toHaveLength(1);
    expect(empty.plugins.get(dockPlugin).runtime.toolDefinitions.get()).toHaveLength(0);
    await Promise.all([populated.dispose(), empty.dispose()]);
  });
});
