import { enableMapSet, produce } from "immer";

import { disposable } from "./disposable";
import { StoreDisposedError } from "./store-disposed-error";
import type { ReadonlyStore, StoreListener, StoreOptions, WritableStore } from "./store-types";

enableMapSet();

export const createStore = <TState>(
  initialState: TState,
  options: StoreOptions<TState> = {},
): WritableStore<TState> => {
  const equality = options.equality ?? Object.is;
  const listeners = new Set<StoreListener<TState>>();
  const notifyListeners = new Set<() => void>();

  let state = initialState;
  let disposed = false;
  let notifying = false;
  let hasPendingNotification = false;
  let pendingPreviousState = initialState;

  const assertActive = () => {
    if (disposed) {
      throw new StoreDisposedError(options.name);
    }
  };

  const get = (): TState => state;

  const select = <TResult>(selector: (value: TState) => TResult): TResult => selector(state);

  const flush = (previousState: TState): void => {
    if (notifying || disposed) return;

    notifying = true;
    let previous = previousState;
    let firstError: unknown;

    try {
      do {
        hasPendingNotification = false;
        const next = state;

        for (const listener of Array.from(listeners)) {
          if (disposed) break;
          if (!listeners.has(listener)) continue;

          try {
            listener(next, previous);
          } catch (error) {
            firstError ??= error;
          }
        }

        for (const listener of Array.from(notifyListeners)) {
          if (disposed) break;
          if (!notifyListeners.has(listener)) continue;

          try {
            listener();
          } catch (error) {
            firstError ??= error;
          }
        }

        if (hasPendingNotification) {
          previous = pendingPreviousState;
        }
      } while (hasPendingNotification && !disposed);
    } finally {
      notifying = false;
      hasPendingNotification = false;
    }

    if (firstError !== undefined) {
      throw firstError;
    }
  };

  const set = (nextState: TState): void => {
    assertActive();
    if (equality(state, nextState)) return;

    const previousState = state;
    state = nextState;

    if (notifying) {
      if (!hasPendingNotification) {
        hasPendingNotification = true;
        pendingPreviousState = previousState;
      }
      return;
    }

    flush(previousState);
  };

  const update: WritableStore<TState>["update"] = (updater) => {
    set(produce(state, updater));
  };

  const subscribe = (listener: StoreListener<TState>) => {
    assertActive();
    listeners.add(listener);
    return disposable(() => listeners.delete(listener));
  };

  const subscribeNotify = (listener: () => void) => {
    assertActive();
    notifyListeners.add(listener);
    return disposable(() => notifyListeners.delete(listener));
  };

  const readonlyStore: ReadonlyStore<TState> = {
    get,
    select,
    subscribe,
    subscribeNotify,
  };

  const readonly = (): ReadonlyStore<TState> => readonlyStore;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    hasPendingNotification = false;
    listeners.clear();
    notifyListeners.clear();
  };

  return {
    get,
    set,
    update,
    select,
    subscribe,
    subscribeNotify,
    readonly,
    dispose,
  };
};
