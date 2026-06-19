import { createPlugin } from "@ptl/platform-core";

import { createTool } from "../tools/tool-definition";
import { createWorkspace } from "../workspaces/workspace-definition";
import { dockPlugin } from "./dock-plugin";

const tool = createTool({
  id: "tool",
  title: "Tool",
  defaultPlacement: "left-top",
});
const workspace = createWorkspace({
  id: "workspace",
  title: "Workspace",
});
const editorWorkspace = createWorkspace<{ documentId: string }, { documentId: string }>({
  id: "editor",
  title: "Editor",
  singleton: false,
  createState: ({ input }) => input,
});

/** Compile-only assertions for typed Dock contribution contracts. */
export const dockContributionTypeAssertions = createPlugin({
  id: "dock.type-assertions",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dock.workspaces, workspace);
    extensions.contribute(dock.workspaces, editorWorkspace);
    void dock.runtime.workspaces.create(editorWorkspace, {
      input: { documentId: "movie-en" },
    });

    // @ts-expect-error A workspace is not a tool contribution.
    extensions.contribute(dock.tools, workspace);
    // @ts-expect-error A tool is not a workspace contribution.
    extensions.contribute(dock.workspaces, tool);
    // @ts-expect-error Workspace instance input must match its definition.
    void dock.runtime.workspaces.create(editorWorkspace, { input: {} });

    return { expose: {} };
  },
});
