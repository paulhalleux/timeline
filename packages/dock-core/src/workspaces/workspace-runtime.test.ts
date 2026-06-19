import { describe, expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { dockPlugin } from "../plugin/dock-plugin";
import { createWorkspace } from "./workspace-definition";
import { UnknownWorkspaceError, WorkspaceIsNotSingletonError } from "./workspace-errors";

const playerWorkspace = createWorkspace({
  id: "player",
  title: "Player",
  defaultOrder: 20,
  createState: () => ({ zoomMode: "fit" as "fit" | "fill" }),
});

const editorWorkspace = createWorkspace<
  { documentId: string; revision: number },
  { documentId: string }
>({
  id: "editor",
  title: "Editor",
  singleton: false,
  defaultOrder: 10,
  createState: ({ input }) => ({
    documentId: input.documentId,
    revision: 0,
  }),
});

const workspacePlugin = createPlugin({
  id: "workspace.fixture",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.workspaces, playerWorkspace);
    extensions.contribute(dock.workspaces, editorWorkspace);
    return { expose: { playerWorkspace, editorWorkspace } };
  },
});

describe("workspace runtime", () => {
  test("shows singleton workspaces once and confirms adapter focus", async () => {
    const platform = createPlatform({
      plugins: [workspacePlugin, dockPlugin],
    });
    await platform.start();
    const workspaces = platform.plugins.get(dockPlugin).runtime.workspaces;
    const player = workspaces.get(playerWorkspace);

    const first = await player.show();
    const second = await player.show();
    expect(first.instanceId).toBe("player:singleton");
    expect(second.instanceId).toBe(first.instanceId);
    expect(workspaces.layout.get()).toEqual({
      instanceIds: ["player:singleton"],
      activeInstanceId: "player:singleton",
    });

    await player.focus();
    expect(first.snapshot.get().focused).toBe(false);
    expect(workspaces.focusRequest.get()).toEqual({
      instanceId: "player:singleton",
      revision: 1,
    });
    workspaces.resolveFocusRequest(first.instanceId, true);
    expect(first.snapshot.get().focused).toBe(true);
    expect(workspaces.focusRequest.get()).toBeUndefined();
    await platform.dispose();
  });

  test("creates typed multi-instance workspaces and preserves local state", async () => {
    const platform = createPlatform({
      plugins: [dockPlugin, workspacePlugin],
    });
    await platform.start();
    const workspaces = platform.plugins.get(dockPlugin).runtime.workspaces;

    const first = await workspaces.create(editorWorkspace, {
      input: { documentId: "movie-en" },
    });
    const second = await workspaces.create(editorWorkspace, {
      input: { documentId: "movie-fr" },
    });
    first.updateState((state) => {
      state.revision += 1;
    });

    expect(first.state.get()).toEqual({ documentId: "movie-en", revision: 1 });
    expect(second.state.get()).toEqual({ documentId: "movie-fr", revision: 0 });
    expect(workspaces.layout.get()).toEqual({
      instanceIds: [first.instanceId, second.instanceId],
      activeInstanceId: second.instanceId,
    });

    await second.close();
    expect(workspaces.layout.get().activeInstanceId).toBe(first.instanceId);
    await platform.dispose();
  });

  test("rejects invalid access and removes instances with their contribution", async () => {
    const platform = createPlatform({
      plugins: [dockPlugin, workspacePlugin],
    });
    await platform.start();
    const workspaces = platform.plugins.get(dockPlugin).runtime.workspaces;

    expect(() => workspaces.get(editorWorkspace as never)).toThrow(WorkspaceIsNotSingletonError);
    const unknown = createWorkspace({ id: "unknown", title: "Unknown" });
    expect(() => workspaces.get(unknown)).toThrow(UnknownWorkspaceError);
    await workspaces.get(playerWorkspace).show();

    await platform.dispose();
    expect(workspaces.instances.get()).toHaveLength(0);
  });
});
