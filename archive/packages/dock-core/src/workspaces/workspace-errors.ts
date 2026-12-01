/** Thrown when runtime access targets a workspace that is not contributed. */
export class UnknownWorkspaceError extends Error {
  /**
   * Creates an unknown-workspace error.
   *
   * @param workspaceId - Missing workspace definition identifier.
   */
  constructor(readonly workspaceId: string) {
    super(`Unknown workspace "${workspaceId}"`);
    this.name = "UnknownWorkspaceError";
  }
}

/** Thrown when singleton-only access targets a multi-instance workspace. */
export class WorkspaceIsNotSingletonError extends Error {
  /**
   * Creates a singleton contract error.
   *
   * @param workspaceId - Multi-instance workspace identifier.
   */
  constructor(readonly workspaceId: string) {
    super(`Workspace "${workspaceId}" supports multiple instances`);
    this.name = "WorkspaceIsNotSingletonError";
  }
}
