import { createStore, type ReadonlyStore, type WritableStore } from "@ptl/store";

import type { ContributionOwner } from "../ownership/contribution-owner";
import { DuplicateContextKeyIdError } from "./context-errors";
import type { ContextExpression } from "./context-expression";
import { isContextKey, type ContextKey } from "./context-key";
import type { ContextReader, ContextService, OwnedContextService } from "./context-types";

interface ContextKeyDefinition {
  readonly key: ContextKey<unknown>;
  readonly ownerId: string;
}

interface SelectedValue<TValue> {
  readonly read: () => TValue;
  readonly store: WritableStore<TValue>;
}

interface ContextRuntime {
  readonly service: ContextService;
  readonly reader: ContextReader;
  createOwnedService(owner: ContributionOwner): OwnedContextService;
  registerExposedKeys(ownerId: string, owner: ContributionOwner, exposed: unknown): void;
}

/**
 * Creates a per-platform typed context and expression runtime.
 *
 * @returns Public, read-only, and setup-owned context capabilities.
 * @internal
 */
export const createContextRuntime = (): ContextRuntime => {
  const definitions = new Map<object, ContextKeyDefinition>();
  const definitionsById = new Map<string, ContextKeyDefinition>();
  const values = new Map<object, unknown>();
  const keySelections = new Map<object, SelectedValue<unknown>>();
  const expressionSelections = new Map<ContextExpression, SelectedValue<boolean>>();
  let batchDepth = 0;
  let dirty = false;

  const get = <TValue>(key: ContextKey<TValue>): TValue =>
    values.has(key) ? (values.get(key) as TValue) : key.defaultValue;

  const evaluate = (expression: ContextExpression): boolean => {
    if (isContextKey(expression)) return get(expression);

    switch (expression.type) {
      case "and":
        return expression.operands.every(evaluate);
      case "or":
        return expression.operands.some(evaluate);
      case "not":
        return !evaluate(expression.operand);
      case "equals":
        return Object.is(get(expression.key), expression.value);
      case "notEquals":
        return !Object.is(get(expression.key), expression.value);
      case "truthy":
        return Boolean(get(expression.key));
      case "falsy":
        return !get(expression.key);
    }
  };

  const flush = (): void => {
    dirty = false;
    for (const selection of keySelections.values()) {
      selection.store.set(selection.read());
    }
    for (const selection of expressionSelections.values()) {
      selection.store.set(selection.read());
    }
  };

  const markDirty = (): void => {
    if (batchDepth > 0) {
      dirty = true;
      return;
    }
    flush();
  };

  const batch = <TResult>(callback: () => TResult): TResult => {
    batchDepth += 1;
    try {
      return callback();
    } finally {
      batchDepth -= 1;
      if (batchDepth === 0 && dirty) flush();
    }
  };

  const set = <TValue>(key: ContextKey<TValue>, value: TValue): void => {
    if (Object.is(get(key), value)) return;
    values.set(key, value);
    markDirty();
  };

  const reset = <TValue>(key: ContextKey<TValue>): void => {
    if (!values.has(key)) return;
    values.delete(key);
    markDirty();
  };

  function select<TValue>(key: ContextKey<TValue>): ReadonlyStore<TValue>;
  function select(expression: ContextExpression): ReadonlyStore<boolean>;
  function select(
    keyOrExpression: ContextKey<unknown> | ContextExpression,
  ): ReadonlyStore<unknown> {
    if (isContextKey(keyOrExpression)) {
      let selection = keySelections.get(keyOrExpression);
      if (!selection) {
        const read = () => get(keyOrExpression);
        selection = {
          read,
          store: createStore(read(), {
            name: `context:${keyOrExpression.id}`,
          }),
        };
        keySelections.set(keyOrExpression, selection);
      }
      return selection.store.readonly();
    }

    let selection = expressionSelections.get(keyOrExpression);
    if (!selection) {
      const read = () => evaluate(keyOrExpression);
      selection = {
        read,
        store: createStore(read(), {
          name: "context-expression",
        }),
      };
      expressionSelections.set(keyOrExpression, selection);
    }
    return selection.store.readonly();
  }

  const reader: ContextReader = Object.freeze({
    get,
    evaluate,
    select,
  });

  const service: ContextService = Object.freeze({
    ...reader,
    set,
    reset,
    batch,
  });

  const unregisterKey = (key: ContextKey<unknown>): void => {
    const definition = definitions.get(key);
    if (!definition) return;
    definitions.delete(key);
    definitionsById.delete(key.id);
    reset(key);
  };

  const registerKey = (
    ownerId: string,
    owner: ContributionOwner,
    key: ContextKey<unknown>,
  ): void => {
    if (definitions.has(key)) return;
    const existing = definitionsById.get(key.id);
    if (existing) {
      throw new DuplicateContextKeyIdError(
        key.id,
        existing.ownerId,
        ownerId,
        existing.key.defaultValue,
        key.defaultValue,
      );
    }

    const definition = { key, ownerId };
    definitions.set(key, definition);
    definitionsById.set(key.id, definition);
    owner.add(() => unregisterKey(key));
  };

  const registerExposedKeys = (
    ownerId: string,
    owner: ContributionOwner,
    exposed: unknown,
  ): void => {
    const visited = new WeakSet<object>();

    const visit = (value: unknown): void => {
      if (typeof value !== "object" || value === null) return;
      if (visited.has(value)) return;
      visited.add(value);

      if (isContextKey(value)) {
        registerKey(ownerId, owner, value);
        return;
      }
      for (const nested of Object.values(value)) visit(nested);
    };

    visit(exposed);
  };

  return {
    service,
    reader,

    createOwnedService(owner: ContributionOwner): OwnedContextService {
      return Object.freeze({
        ...service,
        bind<TState, TValue>({
          key,
          store,
          select: selector,
        }: {
          key: ContextKey<TValue>;
          store: ReadonlyStore<TState>;
          select: (state: TState) => TValue;
        }): void {
          set(key, selector(store.get()));
          owner.add(store.subscribeSelector(selector, (value) => set(key, value)));
        },
      });
    },

    registerExposedKeys,
  };
};
