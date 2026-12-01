import { createContextKey } from "@ptl/platform-core";

/** Identifier of the active tool across all placements, when any. */
export const activeToolId = createContextKey<string | undefined>({
  id: "dock.activeToolId",
  defaultValue: undefined,
});

/** Identifier of the tool containing actual adapter-confirmed focus. */
export const focusedToolId = createContextKey<string | undefined>({
  id: "dock.focusedToolId",
  defaultValue: undefined,
});

/** Definition identifier of the active central workspace. */
export const activeWorkspaceId = createContextKey<string | undefined>({
  id: "dock.activeWorkspaceId",
  defaultValue: undefined,
});

/** Definition identifier of the workspace containing actual focus. */
export const focusedWorkspaceId = createContextKey<string | undefined>({
  id: "dock.focusedWorkspaceId",
  defaultValue: undefined,
});
