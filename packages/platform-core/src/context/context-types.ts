import type { ReadonlyStore } from "@ptl/store";

import type { ContextExpression } from "./context-expression";
import type { ContextKey } from "./context-key";

/** Read-only typed access to platform context values and conditions. */
export interface ContextReader {
  /** Returns the current value or the key's default. */
  get<TValue>(key: ContextKey<TValue>): TValue;
  /** Evaluates a structural expression against current values. */
  evaluate(expression: ContextExpression): boolean;
  /** Returns a stable reactive store for one context key. */
  select<TValue>(key: ContextKey<TValue>): ReadonlyStore<TValue>;
  /** Returns a stable reactive store for one expression. */
  select(expression: ContextExpression): ReadonlyStore<boolean>;
}

/** Public context mutation capability. */
export interface ContextService extends ContextReader {
  /** Assigns a typed context value. */
  set<TValue>(key: ContextKey<TValue>, value: TValue): void;
  /** Restores a key to its default value. */
  reset<TValue>(key: ContextKey<TValue>): void;
  /** Coalesces dependent notifications until the callback completes. */
  batch<TResult>(callback: () => TResult): TResult;
}

/** Explicit domain-store projection bound to a context key. */
export interface ContextBinding<TState, TValue> {
  /** Target context key. */
  readonly key: ContextKey<TValue>;
  /** Observable domain store. */
  readonly store: ReadonlyStore<TState>;
  /** Selects the context projection from domain state. */
  readonly select: (state: TState) => TValue;
}

/** Setup-scoped context writer with automatically owned store bindings. */
export interface OwnedContextService extends ContextService {
  /** Binds a domain-store projection and synchronizes it immediately. */
  bind<TState, TValue>(binding: ContextBinding<TState, TValue>): void;
}
