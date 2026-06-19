/** Authoring options accepted by {@link createWorkspace}. */
export interface WorkspaceDefinitionOptions<TState> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly order?: number;
  readonly createState?: () => TState;
}

/** Immutable central-content contribution token. */
export interface WorkspaceDefinition<TState = unknown> {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly order: number;
  readonly createState: () => TState;
  readonly __state?: TState;
}

/**
 * Creates an immutable typed central workspace definition.
 *
 * @typeParam TState - Local state created independently for each platform instance.
 * @param options - Static identity, ordering, and state factory.
 * @returns A frozen framework-neutral workspace token.
 */
export const createWorkspace = <TState = undefined>(
  options: WorkspaceDefinitionOptions<TState>,
): WorkspaceDefinition<TState> => {
  if (options.id.length === 0) throw new TypeError("Workspace id must not be empty");
  if (options.title.length === 0) throw new TypeError("Workspace title must not be empty");

  return Object.freeze({
    id: options.id,
    title: options.title,
    description: options.description,
    order: options.order ?? 0,
    createState: options.createState ?? (() => undefined as TState),
  });
};
