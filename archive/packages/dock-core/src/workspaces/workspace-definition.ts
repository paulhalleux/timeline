import type { LocalizedText } from "@ptl/platform-core";

/** Context passed to a workspace's per-instance state factory. */
export interface WorkspaceFactoryContext<TInput> {
  readonly instanceId: string;
  readonly input: TInput;
}

/** Authoring options accepted by {@link createWorkspace}. */
export interface WorkspaceDefinitionOptions<TState, TInput> {
  readonly id: string;
  readonly title: LocalizedText;
  readonly description?: LocalizedText;
  readonly rendererId?: string;
  readonly singleton?: boolean;
  readonly defaultOrder?: number;
  readonly createState?: (context: WorkspaceFactoryContext<TInput>) => TState;
}

/** Immutable central-content contribution token. */
export interface WorkspaceDefinition<TState = unknown, TInput = void> {
  readonly id: string;
  readonly title: LocalizedText;
  readonly description?: LocalizedText;
  readonly rendererId: string;
  readonly singleton: boolean;
  readonly defaultOrder: number;
  readonly createState: (context: WorkspaceFactoryContext<TInput>) => TState;
  readonly __state?: TState;
  readonly __input?: TInput;
}

/** Any workspace definition accepted by runtime registries. */
export type AnyWorkspaceDefinition = WorkspaceDefinition<any, any>;

/**
 * Creates an immutable typed central workspace definition.
 *
 * @typeParam TState - Local state created independently for each workspace instance.
 * @typeParam TInput - Input required when creating a workspace instance.
 * @param options - Static identity, ordering, and state factory.
 * @returns A frozen framework-neutral workspace token.
 */
export const createWorkspace = <TState = undefined, TInput = void>(
  options: WorkspaceDefinitionOptions<TState, TInput>,
): WorkspaceDefinition<TState, TInput> => {
  if (options.id.length === 0) throw new TypeError("Workspace id must not be empty");
  if (options.title.length === 0) throw new TypeError("Workspace title must not be empty");

  return Object.freeze({
    id: options.id,
    title: options.title,
    description: options.description,
    rendererId: options.rendererId ?? options.id,
    singleton: options.singleton ?? true,
    defaultOrder: options.defaultOrder ?? 0,
    createState: options.createState ?? (() => undefined as TState),
  });
};
