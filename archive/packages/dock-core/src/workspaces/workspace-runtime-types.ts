import type { ReadonlyStore } from "@ptl/store";
import type { WritableDraft } from "immer";

import type { WorkspaceDefinition } from "./workspace-definition";

/** Runtime snapshot for one central workspace instance. */
export interface WorkspaceInstanceState<TState = unknown> {
  readonly instanceId: string;
  readonly workspaceId: string;
  readonly active: boolean;
  readonly focused: boolean;
  readonly order: number;
  readonly state: TState;
}

/** Canonical tab-strip layout for central workspace instances. */
export interface WorkspaceLayoutState {
  readonly instanceIds: readonly string[];
  readonly activeInstanceId?: string;
}

/** Adapter focus request emitted after a workspace is made active. */
export interface WorkspaceFocusRequest {
  readonly instanceId: string;
  readonly revision: number;
}

/** Typed handle for one concrete workspace instance. */
export interface WorkspaceInstanceHandle<TState> {
  readonly instanceId: string;
  readonly snapshot: ReadonlyStore<WorkspaceInstanceState<TState>>;
  readonly state: ReadonlyStore<TState>;
  updateState(updater: (draft: WritableDraft<TState>) => void): void;
  show(): Promise<void>;
  focus(): Promise<void>;
  close(): Promise<void>;
}

/** Singleton workspace operations available without manually creating an instance. */
export interface SingletonWorkspaceHandle<TState> {
  readonly definition: WorkspaceDefinition<TState, void>;
  readonly snapshot: ReadonlyStore<WorkspaceInstanceState<TState> | undefined>;
  show(): Promise<WorkspaceInstanceHandle<TState>>;
  focus(): Promise<WorkspaceInstanceHandle<TState>>;
  close(): Promise<void>;
}

/** Runtime capability for central workspace instances. */
export interface WorkspaceRuntimeService {
  readonly instances: ReadonlyStore<readonly WorkspaceInstanceState[]>;
  readonly layout: ReadonlyStore<WorkspaceLayoutState>;
  readonly focusRequest: ReadonlyStore<WorkspaceFocusRequest | undefined>;
  get<TState>(definition: WorkspaceDefinition<TState, void>): SingletonWorkspaceHandle<TState>;
  create<TState, TInput>(
    definition: WorkspaceDefinition<TState, TInput>,
    options: { readonly input: TInput },
  ): Promise<WorkspaceInstanceHandle<TState>>;
  getInstance<TState>(instanceId: string): WorkspaceInstanceHandle<TState>;
  resolveFocusRequest(instanceId: string, success: boolean): void;
  reportBlur(instanceId: string): void;
}
