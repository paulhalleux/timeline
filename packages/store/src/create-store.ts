import { enableMapSet, produce } from "immer";

import { disposable } from "./disposable";
import { StoreDisposedError } from "./store-disposed-error";
import type {
  ReadonlyStore,
  SelectorSubscriptionOptions,
  StoreListener,
  StoreOptions,
  WritableStore,
} from "./store-types";
import {
  enqueueTransactionParticipant,
  removeTransactionParticipant,
  type TransactionParticipant,
} from "./transaction-coordinator";

enableMapSet();

/**
 * Creates a mutable observable store around an initial state snapshot.
 *
 * The store uses reference equality by default, Immer for draft-based updates,
 * explicit subscription APIs, synchronous transactions, and optional
 * multi-store coordination. Public snapshots should be treated as immutable.
 *
 * After disposal, {@link ReadonlyStore.get} and {@link ReadonlyStore.select}
 * continue to expose the final snapshot; writes and new subscriptions throw
 * {@link StoreDisposedError}.
 *
 * @typeParam TState - State snapshot type inferred from `initialState`.
 * @param initialState - Initial state snapshot. It is returned by identity until
 * the first effective write.
 * @param options - Equality, coordinator, and debug-name options.
 * @returns A writable store with stable method identities.
 *
 * @example
 * ```ts
 * const counter = createStore({ count: 0 });
 *
 * counter.update((state) => {
 *   state.count += 1;
 * });
 *
 * counter.get().count; // 1
 * ```
 */
export const createStore = <TState>(
  initialState: TState,
  options: StoreOptions<TState> = {},
): WritableStore<TState> => {
  const equality = options.equality ?? Object.is;
  const listeners = new Set<StoreListener<TState>>();
  const selectorListeners = new Set<() => void>();
  const notifyListeners = new Set<() => void>();

  let state = initialState;
  let disposed = false;
  let notifying = false;
  let hasPendingNotification = false;
  let pendingPreviousState = initialState;
  let transactionDepth = 0;
  let transactionStartState = initialState;
  let hasCoordinatorNotification = false;
  let coordinatorPreviousState = initialState;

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

        for (const listener of Array.from(selectorListeners)) {
          if (disposed) break;
          if (!selectorListeners.has(listener)) continue;

          try {
            listener();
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

  const commit = (previousState: TState, allowCoordinator = true): void => {
    if (disposed || equality(previousState, state)) return;

    if (allowCoordinator && options.coordinator?.active) {
      if (!hasCoordinatorNotification) {
        hasCoordinatorNotification = true;
        coordinatorPreviousState = previousState;
      }
      enqueueTransactionParticipant(options.coordinator, participant);
      return;
    }

    if (notifying) {
      if (!hasPendingNotification) {
        hasPendingNotification = true;
        pendingPreviousState = previousState;
      }
      return;
    }

    flush(previousState);
  };

  const participant: TransactionParticipant = {
    flushPendingNotification() {
      if (!hasCoordinatorNotification) return;

      const previousState = coordinatorPreviousState;
      hasCoordinatorNotification = false;
      commit(previousState, false);
    },
  };

  const set = (nextState: TState): void => {
    assertActive();
    if (equality(state, nextState)) return;

    const previousState = state;
    state = nextState;

    if (transactionDepth > 0) return;

    commit(previousState);
  };

  const update: WritableStore<TState>["update"] = (updater) => {
    assertActive();
    set(produce(state, updater));
  };

  const transaction = <TResult>(callback: () => TResult): TResult => {
    assertActive();
    const isRootTransaction = transactionDepth === 0;
    if (isRootTransaction) {
      transactionStartState = state;
    }

    transactionDepth += 1;

    let result!: TResult;
    let callbackFailed = false;
    let callbackError: unknown;

    try {
      result = callback();
    } catch (error) {
      callbackFailed = true;
      callbackError = error;
    }

    transactionDepth -= 1;

    let notificationFailed = false;
    let notificationError: unknown;

    if (isRootTransaction) {
      try {
        commit(transactionStartState);
      } catch (error) {
        notificationFailed = true;
        notificationError = error;
      }
    }

    if (callbackFailed) throw callbackError;
    if (notificationFailed) throw notificationError;
    return result;
  };

  const subscribe = (listener: StoreListener<TState>) => {
    assertActive();
    listeners.add(listener);
    return disposable(() => listeners.delete(listener));
  };

  const subscribeSelector = <TSelected>(
    selector: (value: TState) => TSelected,
    listener: (next: TSelected, previous: TSelected) => void,
    selectorOptions: SelectorSubscriptionOptions<TSelected> = {},
  ) => {
    assertActive();

    const selectedEquality = selectorOptions.equality ?? Object.is;
    let selected = selector(state);

    const notify = () => {
      const nextSelected = selector(state);
      if (selectedEquality(selected, nextSelected)) return;

      const previousSelected = selected;
      selected = nextSelected;
      listener(nextSelected, previousSelected);
    };

    selectorListeners.add(notify);

    if (selectorOptions.fireImmediately) {
      try {
        listener(selected, selected);
      } catch (error) {
        selectorListeners.delete(notify);
        throw error;
      }
    }

    return disposable(() => selectorListeners.delete(notify));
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
    subscribeSelector,
    subscribeNotify,
  };

  const readonly = (): ReadonlyStore<TState> => readonlyStore;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    hasPendingNotification = false;
    hasCoordinatorNotification = false;
    listeners.clear();
    selectorListeners.clear();
    notifyListeners.clear();
    if (options.coordinator) {
      removeTransactionParticipant(options.coordinator, participant);
    }
  };

  return {
    get,
    set,
    update,
    transaction,
    select,
    subscribe,
    subscribeSelector,
    subscribeNotify,
    readonly,
    dispose,
  };
};
