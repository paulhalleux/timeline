import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { dockPlugin } from "../plugin/dock-plugin";
import { createTool } from "../tools/tool-definition";
import { createWorkspace } from "../workspaces/workspace-definition";

const inspectorTool = createTool({
  id: "inspector",
  title: "Inspector",
  defaultPlacement: "right-top",
});

const editorWorkspace = createWorkspace({
  id: "editor",
  title: "Editor",
});

const focusFixturePlugin = createPlugin({
  id: "focus.fixture",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, inspectorTool);
    extensions.contribute(dock.workspaces, editorWorkspace);
    return { expose: { inspectorTool, editorWorkspace } };
  },
});

describe("dock focus runtime", () => {
  test("unifies requests, confirms real focus, projects context, and falls back", async () => {
    const platform = createPlatform({
      plugins: [dockPlugin, focusFixturePlugin],
    });
    await platform.start();
    const dock = platform.plugins.get(dockPlugin);
    const editor = await dock.runtime.workspaces.get(editorWorkspace).show();
    const inspector = dock.runtime.tools.get(inspectorTool);

    await inspector.focus();
    const rejected = dock.runtime.adapter.request.get()!;
    expect(rejected.target).toEqual({ type: "tool", toolId: "inspector" });
    dock.runtime.adapter.resolveFocusRequest(rejected.id, { success: false });
    expect(inspector.snapshot.get().focused).toBe(false);

    await inspector.focus();
    const request = dock.runtime.adapter.request.get()!;
    dock.runtime.adapter.resolveFocusRequest(request.id, { success: true });
    expect(inspector.snapshot.get().focused).toBe(true);
    expect(platform.context.get(dock.contextKeys.focusedToolId)).toBe("inspector");
    expect(platform.context.get(inspectorTool.context.focused)).toBe(true);
    expect(platform.context.get(inspectorTool.context.active)).toBe(true);

    await inspector.hide();
    await Promise.resolve();
    const fallback = dock.runtime.adapter.request.get()!;
    expect(fallback.target).toEqual({
      type: "workspace",
      instanceId: editor.instanceId,
    });
    dock.runtime.adapter.resolveFocusRequest(fallback.id, { success: true });
    expect(editor.snapshot.get().focused).toBe(true);
    expect(platform.context.get(dock.contextKeys.focusedWorkspaceId)).toBe("editor");
    expect(platform.context.get(inspectorTool.context.hidden)).toBe(true);

    dock.runtime.adapter.reportBlur({
      type: "workspace",
      instanceId: editor.instanceId,
    });
    expect(editor.snapshot.get().focused).toBe(false);
    expect(platform.context.get(dock.contextKeys.focusedWorkspaceId)).toBeUndefined();
    expect(dock.runtime.adapter.recentFocusTargets.get()).toEqual([
      { type: "workspace", instanceId: editor.instanceId },
      { type: "tool", toolId: "inspector" },
    ]);
    await platform.dispose();
  });

  test("requests focus again after moving a focused tool", async () => {
    const platform = createPlatform({
      plugins: [focusFixturePlugin, dockPlugin],
    });
    await platform.start();
    const dock = platform.plugins.get(dockPlugin);
    const inspector = dock.runtime.tools.get(inspectorTool);

    await inspector.focus();
    const first = dock.runtime.adapter.request.get()!;
    dock.runtime.adapter.resolveFocusRequest(first.id, { success: true });
    await inspector.move("left-top");
    const moved = dock.runtime.adapter.request.get()!;

    expect(moved.target).toEqual({ type: "tool", toolId: "inspector" });
    expect(moved.id).not.toBe(first.id);
    expect(inspector.snapshot.get().focused).toBe(false);
    await platform.dispose();
  });
});
