import { createDerivedStore, createStore, type DerivedStore, type ReadonlyStore } from "@ptl/store";
import type { ContributionOwner } from "@ptl/platform-core";

import type { AnyWorkspaceDefinition, WorkspaceDefinition } from "./workspace-definition";
import { UnknownWorkspaceError, WorkspaceIsNotSingletonError } from "./workspace-errors";
import type {
  SingletonWorkspaceHandle,
  WorkspaceFocusRequest,
  WorkspaceInstanceHandle,
  WorkspaceInstanceState,
  WorkspaceLayoutState,
  WorkspaceRuntimeService,
} from "./workspace-runtime-types";

interface WorkspaceRuntimeSnapshot {
  readonly instances: readonly WorkspaceInstanceState[];
  readonly activeInstanceId?: string;
  readonly focusRequest?: WorkspaceFocusRequest;
}

interface WorkspaceRuntime {
  readonly service: WorkspaceRuntimeService;
  dispose(): void;
}

/**
 * Creates the central-workspace runtime over a reactive definition list.
 *
 * @param definitions - Active workspace contributions.
 * @param owner - Dock plugin ownership scope.
 * @returns Workspace service and deterministic cleanup capability.
 * @internal
 */
export const createWorkspaceRuntime = (
  definitions: ReadonlyStore<readonly AnyWorkspaceDefinition[]>,
  owner: ContributionOwner,
): WorkspaceRuntime => {
  const snapshot = createStore<WorkspaceRuntimeSnapshot>(
    { instances: Object.freeze([]) },
    { name: "dock.workspaces" },
  );
  const instances = createDerivedStore(snapshot, (value) => value.instances, {
    name: "dock.workspace.instances",
  });
  const layout = createDerivedStore(
    snapshot,
    (value): WorkspaceLayoutState =>
      Object.freeze({
        instanceIds: Object.freeze(value.instances.map((instance) => instance.instanceId)),
        activeInstanceId: value.activeInstanceId,
      }),
    {
      equality: (left, right) =>
        left.activeInstanceId === right.activeInstanceId &&
        left.instanceIds.length === right.instanceIds.length &&
        left.instanceIds.every((id, index) => id === right.instanceIds[index]),
      name: "dock.workspace.layout",
    },
  );
  const focusRequest = createDerivedStore(snapshot, (value) => value.focusRequest, {
    name: "dock.workspace.focus-request",
  });
  const instanceHandles = new Map<string, WorkspaceInstanceHandle<unknown>>();
  const instanceStores = new Map<
    string,
    {
      readonly snapshot: DerivedStore<WorkspaceInstanceState<unknown>>;
      readonly state: DerivedStore<unknown>;
    }
  >();
  const singletonHandles = new Map<object, SingletonWorkspaceHandle<unknown>>();
  let nextInstanceId = 1;
  let focusRevision = 0;

  const requireDefinition = <TState, TInput>(
    definition: WorkspaceDefinition<TState, TInput>,
  ): WorkspaceDefinition<TState, TInput> => {
    if (!definitions.get().includes(definition as AnyWorkspaceDefinition)) {
      throw new UnknownWorkspaceError(definition.id);
    }
    return definition;
  };

  const requireInstance = (instanceId: string): WorkspaceInstanceState => {
    const instance = snapshot
      .get()
      .instances.find((candidate) => candidate.instanceId === instanceId);
    if (!instance) throw new UnknownWorkspaceError(instanceId);
    return instance;
  };

  const activate = (instanceId: string, requestFocus: boolean): void => {
    requireInstance(instanceId);
    snapshot.update((value) => {
      value.activeInstanceId = instanceId;
      for (const instance of value.instances) {
        instance.active = instance.instanceId === instanceId;
        if (instance.instanceId !== instanceId) instance.focused = false;
      }
      if (requestFocus) {
        value.focusRequest = {
          instanceId,
          revision: ++focusRevision,
        };
      }
    });
  };

  const close = (instanceId: string): void => {
    requireInstance(instanceId);
    const stores = instanceStores.get(instanceId);
    stores?.state.dispose();
    stores?.snapshot.dispose();
    instanceStores.delete(instanceId);
    snapshot.update((value) => {
      const index = value.instances.findIndex((instance) => instance.instanceId === instanceId);
      value.instances.splice(index, 1);
      if (value.activeInstanceId !== instanceId) return;
      const replacement = value.instances[Math.min(index, value.instances.length - 1)];
      value.activeInstanceId = replacement?.instanceId;
      if (replacement) replacement.active = true;
      if (value.focusRequest?.instanceId === instanceId) {
        value.focusRequest = undefined;
      }
    });
    instanceHandles.delete(instanceId);
  };

  const createInstanceHandle = <TState>(instanceId: string): WorkspaceInstanceHandle<TState> => {
    const existing = instanceHandles.get(instanceId);
    if (existing) return existing as WorkspaceInstanceHandle<TState>;

    const instanceSnapshot = createDerivedStore(
      snapshot,
      (value) =>
        value.instances.find(
          (instance) => instance.instanceId === instanceId,
        ) as WorkspaceInstanceState<TState>,
      { name: `dock.workspace:${instanceId}` },
    );
    const state = createDerivedStore(instanceSnapshot, (value) => value.state, {
      name: `dock.workspace-state:${instanceId}`,
    });
    owner.add(instanceSnapshot);
    owner.add(state);
    instanceStores.set(instanceId, {
      snapshot: instanceSnapshot as DerivedStore<WorkspaceInstanceState<unknown>>,
      state,
    });

    const handle: WorkspaceInstanceHandle<TState> = Object.freeze({
      instanceId,
      snapshot: instanceSnapshot,
      state,
      updateState(updater: Parameters<WorkspaceInstanceHandle<TState>["updateState"]>[0]) {
        requireInstance(instanceId);
        snapshot.update((value) => {
          const instance = value.instances.find((candidate) => candidate.instanceId === instanceId);
          updater(instance!.state as never);
        });
      },
      async show() {
        activate(instanceId, false);
      },
      async focus() {
        activate(instanceId, true);
      },
      async close() {
        close(instanceId);
      },
    });
    instanceHandles.set(instanceId, handle as WorkspaceInstanceHandle<unknown>);
    return handle;
  };

  const create = async <TState, TInput>(
    definition: WorkspaceDefinition<TState, TInput>,
    input: TInput,
  ): Promise<WorkspaceInstanceHandle<TState>> => {
    requireDefinition(definition);
    if (definition.singleton) {
      const existing = snapshot
        .get()
        .instances.find((instance) => instance.workspaceId === definition.id);
      if (existing) {
        activate(existing.instanceId, false);
        return createInstanceHandle(existing.instanceId);
      }
    }

    const instanceId = definition.singleton
      ? `${definition.id}:singleton`
      : `${definition.id}:${nextInstanceId++}`;
    const state = definition.createState({ instanceId, input });
    snapshot.update((value) => {
      for (const instance of value.instances) instance.active = false;
      value.instances.push({
        instanceId,
        workspaceId: definition.id,
        active: true,
        focused: false,
        order: definition.defaultOrder,
        state,
      });
      value.instances.sort(
        (left, right) =>
          left.order - right.order || left.instanceId.localeCompare(right.instanceId),
      );
      value.activeInstanceId = instanceId;
    });
    return createInstanceHandle(instanceId);
  };

  const definitionSubscription = definitions.subscribe((nextDefinitions) => {
    const activeIds = new Set(nextDefinitions.map((definition) => definition.id));
    for (const instance of snapshot.get().instances) {
      if (!activeIds.has(instance.workspaceId)) close(instance.instanceId);
    }
    for (const [definition] of singletonHandles) {
      if (!nextDefinitions.includes(definition as AnyWorkspaceDefinition)) {
        singletonHandles.delete(definition);
      }
    }
  });

  const service: WorkspaceRuntimeService = Object.freeze({
    instances,
    layout,
    focusRequest,
    get<TState>(definition: WorkspaceDefinition<TState, void>): SingletonWorkspaceHandle<TState> {
      requireDefinition(definition);
      if (!definition.singleton) {
        throw new WorkspaceIsNotSingletonError(definition.id);
      }
      const existing = singletonHandles.get(definition);
      if (existing) return existing as SingletonWorkspaceHandle<TState>;

      const instanceSnapshot = createDerivedStore(
        snapshot,
        (value) =>
          value.instances.find((instance) => instance.workspaceId === definition.id) as
            | WorkspaceInstanceState<TState>
            | undefined,
        { name: `dock.workspace-singleton:${definition.id}` },
      );
      owner.add(instanceSnapshot);
      const handle: SingletonWorkspaceHandle<TState> = Object.freeze({
        definition,
        snapshot: instanceSnapshot,
        async show() {
          return create(definition, undefined);
        },
        async focus() {
          const instance = await create(definition, undefined);
          await instance.focus();
          return instance;
        },
        async close() {
          const instance = instanceSnapshot.get();
          if (instance) close(instance.instanceId);
        },
      });
      singletonHandles.set(definition, handle as SingletonWorkspaceHandle<unknown>);
      return handle;
    },
    async create<TState, TInput>(
      definition: WorkspaceDefinition<TState, TInput>,
      options: { readonly input: TInput },
    ): Promise<WorkspaceInstanceHandle<TState>> {
      return create(definition, options.input);
    },
    getInstance<TState>(instanceId: string): WorkspaceInstanceHandle<TState> {
      requireInstance(instanceId);
      return createInstanceHandle(instanceId);
    },
    resolveFocusRequest(instanceId: string, success: boolean): void {
      requireInstance(instanceId);
      snapshot.update((value) => {
        if (success && value.activeInstanceId === instanceId) {
          for (const instance of value.instances) {
            instance.focused = instance.instanceId === instanceId;
          }
        }
        if (value.focusRequest?.instanceId === instanceId) {
          value.focusRequest = undefined;
        }
      });
    },
    reportBlur(instanceId: string): void {
      requireInstance(instanceId);
      snapshot.update((value) => {
        const instance = value.instances.find((candidate) => candidate.instanceId === instanceId);
        if (instance?.focused) instance.focused = false;
      });
    },
  });

  return {
    service,
    dispose() {
      definitionSubscription.dispose();
      instances.dispose();
      layout.dispose();
      focusRequest.dispose();
      snapshot.dispose();
    },
  };
};
