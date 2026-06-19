import { createStore, type WritableStore } from "@ptl/store";

import type { ContextReader } from "../context/context-types";
import type { DiagnosticReporter } from "../diagnostics/diagnostic-types";
import type { ContributionOwner } from "../ownership/contribution-owner";
import type { AnyPluginDefinition, DependencyAccessor } from "../plugins/plugin-types";
import {
  actionHandler,
  type ActionDefinition,
  type ActionInvocationSource,
} from "./action-definition";
import { ActionDisabledError, DuplicateActionError, UnknownActionError } from "./action-errors";
import type {
  ActionExecution,
  ActionExecutionOptions,
  ActionService,
  ActionState,
  OwnedActionService,
} from "./action-types";

interface ActionRecord<TInput, TResult> {
  readonly action: ActionDefinition<TInput, TResult>;
  readonly ownerId: string;
  readonly dependencies: DependencyAccessor<readonly AnyPluginDefinition[]>;
  readonly state: WritableStore<ActionState>;
  readonly stateSubscriptions: { dispose(): void }[];
  readonly executions: Set<AbortController>;
}

interface ActionRuntime {
  readonly service: ActionService;
  createOwnedService(
    ownerId: string,
    owner: ContributionOwner,
    dependencies: DependencyAccessor<readonly AnyPluginDefinition[]>,
  ): OwnedActionService;
}

/**
 * Creates the per-platform action registry and execution service.
 *
 * @param context - Read-only context used for state and handler execution.
 * @returns Public execution and setup-owned registration capabilities.
 * @internal
 */
export const createActionRuntime = (
  context: ContextReader,
  diagnostics: DiagnosticReporter,
): ActionRuntime => {
  const records = new Map<object, ActionRecord<unknown, unknown>>();
  const recordsById = new Map<string, ActionRecord<unknown, unknown>>();
  let executionSequence = 0;

  const requireRecord = <TInput, TResult>(
    action: ActionDefinition<TInput, TResult>,
  ): ActionRecord<TInput, TResult> => {
    const record = records.get(action);
    if (!record) throw new UnknownActionError(action.id);
    return record as ActionRecord<TInput, TResult>;
  };

  const resolveState = <TInput, TResult>(action: ActionDefinition<TInput, TResult>): ActionState =>
    Object.freeze({
      visible: action.visible ? context.evaluate(action.visible) : true,
      enabled: action.enabled ? context.evaluate(action.enabled) : true,
      checked: action.checked ? context.evaluate(action.checked) : undefined,
    });

  const unregister = (action: ActionDefinition<unknown, unknown>): void => {
    const record = records.get(action);
    if (!record) return;
    records.delete(action);
    recordsById.delete(action.id);
    for (const execution of record.executions) {
      execution.abort(new UnknownActionError(action.id));
    }
    record.executions.clear();
    for (const subscription of record.stateSubscriptions) {
      subscription.dispose();
    }
    record.state.dispose();
  };

  const register = <TInput, TResult>(
    ownerId: string,
    owner: ContributionOwner,
    dependencies: DependencyAccessor<readonly AnyPluginDefinition[]>,
    action: ActionDefinition<TInput, TResult>,
  ): ActionDefinition<TInput, TResult> => {
    if (records.has(action)) return action;
    const existing = recordsById.get(action.id);
    if (existing) {
      throw new DuplicateActionError(action.id, existing.ownerId, ownerId);
    }

    const state = createStore(resolveState(action), {
      equality: (left, right) =>
        left.visible === right.visible &&
        left.enabled === right.enabled &&
        left.checked === right.checked,
      name: `action:${action.id}`,
    });
    const stateSubscriptions = [
      ...(action.visible
        ? [context.select(action.visible).subscribeNotify(() => state.set(resolveState(action)))]
        : []),
      ...(action.enabled
        ? [context.select(action.enabled).subscribeNotify(() => state.set(resolveState(action)))]
        : []),
      ...(action.checked
        ? [context.select(action.checked).subscribeNotify(() => state.set(resolveState(action)))]
        : []),
    ];
    const record: ActionRecord<TInput, TResult> = {
      action,
      ownerId,
      dependencies,
      state,
      stateSubscriptions,
      executions: new Set(),
    };
    records.set(action, record as ActionRecord<unknown, unknown>);
    recordsById.set(action.id, record as ActionRecord<unknown, unknown>);
    owner.add(() => unregister(action as ActionDefinition<unknown, unknown>));
    return action;
  };

  const start = <TInput, TResult>(
    action: ActionDefinition<TInput, TResult>,
    input: TInput,
    options: ActionExecutionOptions = {},
  ): ActionExecution<TResult> => {
    const record = requireRecord(action);
    if (!record.state.get().enabled) {
      throw new ActionDisabledError(action.id);
    }

    const controller = new AbortController();
    const id = `${action.id}:${++executionSequence}`;
    const source: ActionInvocationSource = options.source ?? { type: "api" };
    record.executions.add(controller);

    const result = Promise.resolve()
      .then(() =>
        action[actionHandler]({
          input,
          signal: controller.signal,
          context,
          dependencies: record.dependencies,
          source,
        }),
      )
      .catch((error) => {
        diagnostics.report({
          id: `action.execution:${id}`,
          code: "action-execution-failed",
          severity: "error",
          source: "actions",
          kind: "event",
          message: `Action "${action.id}" execution failed`,
          pluginId: record.ownerId,
          details: {
            actionId: action.id,
            executionId: id,
            invocationSource: source,
            error,
          },
        });
        throw error;
      })
      .finally(() => {
        record.executions.delete(controller);
      });

    return {
      id,
      result,
      abort(reason?: unknown) {
        controller.abort(reason);
      },
    };
  };

  const service: ActionService = Object.freeze({
    getState<TInput, TResult>(action: ActionDefinition<TInput, TResult>) {
      return requireRecord(action).state.readonly();
    },

    start<TInput, TResult>(
      action: ActionDefinition<TInput, TResult>,
      inputOrOptions?: TInput | ActionExecutionOptions,
      maybeOptions?: ActionExecutionOptions,
    ): ActionExecution<TResult> {
      const isVoidInvocation =
        arguments.length === 1 ||
        (arguments.length === 2 &&
          typeof inputOrOptions === "object" &&
          inputOrOptions !== null &&
          "source" in inputOrOptions);
      return start(
        action,
        (isVoidInvocation ? undefined : inputOrOptions) as TInput,
        isVoidInvocation ? (inputOrOptions as ActionExecutionOptions | undefined) : maybeOptions,
      );
    },

    execute<TInput, TResult>(
      action: ActionDefinition<TInput, TResult>,
      inputOrOptions?: TInput | ActionExecutionOptions,
      maybeOptions?: ActionExecutionOptions,
    ): Promise<TResult> {
      const isVoidInvocation =
        arguments.length === 1 ||
        (arguments.length === 2 &&
          typeof inputOrOptions === "object" &&
          inputOrOptions !== null &&
          "source" in inputOrOptions);
      try {
        return start(
          action,
          (isVoidInvocation ? undefined : inputOrOptions) as TInput,
          isVoidInvocation ? (inputOrOptions as ActionExecutionOptions | undefined) : maybeOptions,
        ).result;
      } catch (error) {
        return Promise.reject(error);
      }
    },
  });

  return {
    service,

    createOwnedService(
      ownerId: string,
      owner: ContributionOwner,
      dependencies: DependencyAccessor<readonly AnyPluginDefinition[]>,
    ): OwnedActionService {
      return Object.freeze({
        register<TInput, TResult>(
          action: ActionDefinition<TInput, TResult>,
        ): ActionDefinition<TInput, TResult> {
          return register(ownerId, owner, dependencies, action);
        },
      });
    },
  };
};
