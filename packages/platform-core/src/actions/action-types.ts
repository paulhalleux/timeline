import type { ReadonlyStore } from "@ptl/store";

import type { ActionDefinition, ActionInvocationSource } from "./action-definition";

/** Reactive presentation and execution state of a registered action. */
export interface ActionState {
  readonly visible: boolean;
  readonly enabled: boolean;
  readonly checked: boolean | undefined;
}

/** Abortable in-flight action invocation. */
export interface ActionExecution<TResult> {
  /** Unique execution identifier. */
  readonly id: string;
  /** Handler result promise. */
  readonly result: Promise<TResult>;
  /** Aborts the execution signal. */
  abort(reason?: unknown): void;
}

/** Optional metadata used by non-API invocation surfaces. */
export interface ActionExecutionOptions {
  /** Invocation source. @defaultValue `{ type: "api" }` */
  readonly source?: ActionInvocationSource;
}

/** Public typed action execution and observation capability. */
export interface ActionService {
  /** Returns the stable reactive state store for a registered action. */
  getState<TInput, TResult>(action: ActionDefinition<TInput, TResult>): ReadonlyStore<ActionState>;

  /** Starts an action with `void` input. */
  start<TResult>(
    action: ActionDefinition<void, TResult>,
    options?: ActionExecutionOptions,
  ): ActionExecution<TResult>;
  /** Starts an action with typed input. */
  start<TInput, TResult>(
    action: ActionDefinition<TInput, TResult>,
    input: TInput,
    options?: ActionExecutionOptions,
  ): ActionExecution<TResult>;

  /** Executes an action with `void` input. */
  execute<TResult>(
    action: ActionDefinition<void, TResult>,
    options?: ActionExecutionOptions,
  ): Promise<TResult>;
  /** Executes an action with typed input. */
  execute<TInput, TResult>(
    action: ActionDefinition<TInput, TResult>,
    input: TInput,
    options?: ActionExecutionOptions,
  ): Promise<TResult>;
}

/** Setup-scoped action capability that automatically owns registrations. */
export interface OwnedActionService {
  /** Registers and returns a typed action token. */
  register<TInput, TResult>(
    action: ActionDefinition<TInput, TResult>,
  ): ActionDefinition<TInput, TResult>;
}
