import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { dockPlugin } from "../plugin/dock-plugin";
import { createTool } from "../tools/tool-definition";
import { createWorkspace } from "../workspaces/workspace-definition";

const projectTool = createTool({
  id: "project",
  title: "Project",
  rendererId: "project-tree",
  defaultPlacement: "left-top",
});

const timelineTool = createTool({
  id: "timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  constraints: {
    minHeight: 180,
    maxHeight: 500,
  },
});

const editorWorkspace = createWorkspace({
  id: "editor",
  title: "Editor",
  rendererId: "document-editor",
});

const resolvedFixturePlugin = createPlugin({
  id: "resolved.fixture",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, projectTool);
    extensions.contribute(dock.tools, timelineTool);
    extensions.contribute(dock.workspaces, editorWorkspace);
    return { expose: { projectTool, timelineTool, editorWorkspace } };
  },
});

describe("resolved Dock model", () => {
  test("contains complete toolbar, placement, workspace, drag, menu, and focus data", async () => {
    const platform = createPlatform({
      plugins: [resolvedFixturePlugin, dockPlugin],
    });
    await platform.start();
    const dock = platform.plugins.get(dockPlugin);
    const editor = await dock.runtime.workspaces.get(editorWorkspace).show();
    await dock.runtime.tools.get(timelineTool).show();

    const model = dock.runtime.resolved.get();
    expect(model.leftToolbar.topItems[0]).toMatchObject({
      type: "tool",
      title: "Project",
      tool: projectTool,
      draggable: true,
      dragData: {
        toolId: "project",
        sourcePlacement: "left-top",
      },
    });
    expect(model.leftToolbar.bottomItems[0]).toMatchObject({
      type: "tool",
      title: "Timeline",
      panelVisible: true,
      active: true,
    });
    expect(model.placements["bottom-left"]).toMatchObject({
      placement: "bottom-left",
      visible: true,
      minSize: 180,
      maxSize: 500,
      resizable: true,
      activeTool: {
        tool: timelineTool,
        rendererId: "timeline",
      },
    });
    expect(model.workspace).toMatchObject({
      focused: false,
      active: {
        definition: editorWorkspace,
        rendererId: "document-editor",
        instance: { instanceId: editor.instanceId },
      },
    });
    expect(model.workspace.tabs).toHaveLength(1);

    const workspaceReference = model.workspace;
    await dock.runtime.tools.get(projectTool).show();
    expect(dock.runtime.resolved.get().workspace).toBe(workspaceReference);

    await dock.runtime.tools.get(projectTool).hide();
    const hidden = dock.runtime.resolved.get().leftToolbar.bottomItems.at(-1);
    expect(hidden).toMatchObject({
      type: "hidden-tools",
      side: "left",
      hiddenToolIds: ["project"],
      menu: {
        id: "dock.hidden-tools.left",
        items: [{ id: "dock.hidden.left.project" }],
      },
    });
    await platform.dispose();
  });
});
