import { isEqual } from "es-toolkit";
import React from "react";

import type { ReadonlyStore } from "./index";

/**
 * Subscribes a React component to a store and returns its current snapshot.
 *
 * Uses React's external-store protocol and therefore works with writable,
 * read-only, and derived stores. The component rerenders after every committed
 * store notification.
 *
 * @typeParam T - Store state type.
 * @param store - Store to observe.
 * @returns The current state snapshot.
 */
export const useStore = <T>(store: ReadonlyStore<T>): T => {
  return React.useSyncExternalStore(
    (callback: () => void) => {
      const subscription = store.subscribeNotify(callback);
      return () => subscription.dispose();
    },
    () => store.get(),
    () => store.get(),
  );
};

/**
 * Subscribes a React component to a selected store value.
 *
 * The selected result is stabilized with deep equality so equivalent calculated
 * objects preserve their reference across unrelated store changes.
 *
 * @typeParam T - Store state type.
 * @typeParam R - Selected result type.
 * @param store - Store to observe.
 * @param selector - Function that derives the component value.
 * @returns The current selected value.
 */
export const useStoreSelector = <T, R>(store: ReadonlyStore<T>, selector: (state: T) => R): R => {
  const latestRef = React.useRef<R>(selector(store.get()));

  const getSnapshot = React.useCallback(() => {
    const selected = selector(store.get());
    if (isEqual(latestRef.current, selected)) {
      return latestRef.current;
    }
    latestRef.current = selected;
    return selected;
  }, [store, selector]);

  return React.useSyncExternalStore(
    (callback: () => void) => {
      const subscription = store.subscribeNotify(callback);
      return () => subscription.dispose();
    },
    getSnapshot,
    getSnapshot,
  );
};

type ExtractStoreTypes<T extends readonly ReadonlyStore<unknown>[]> = T extends readonly [
  ReadonlyStore<infer D>,
  ...infer Rest extends readonly ReadonlyStore<unknown>[],
]
  ? [D, ...ExtractStoreTypes<Rest>]
  : [];

/**
 * Subscribes a React component to multiple stores and combines their snapshots.
 *
 * The selector receives a tuple matching the input store tuple. The combined
 * result is stabilized with deep equality. This hook observes each store
 * independently; use a shared transaction coordinator when consumers must not
 * observe intermediate multi-store states.
 *
 * @typeParam R - Combined result type.
 * @typeParam S - Tuple of store types.
 * @param stores - Stores to observe.
 * @param selector - Function receiving the current store-value tuple.
 * @returns The current combined value.
 */
export const useStoreCombine = <R, S extends readonly ReadonlyStore<unknown>[]>(
  stores: S,
  selector: (values: ExtractStoreTypes<S>) => R,
): R => {
  const latestRef = React.useRef<R>(
    selector(stores.map((store) => store.get()) as ExtractStoreTypes<S>),
  );

  const getSnapshot = React.useCallback(() => {
    const selected = selector(stores.map((store) => store.get()) as ExtractStoreTypes<S>);
    if (isEqual(latestRef.current, selected)) {
      return latestRef.current;
    }
    latestRef.current = selected;
    return selected;
  }, [selector, stores]);

  return React.useSyncExternalStore(
    (cb: () => void) => {
      const subscriptions = stores.map((store) => store.subscribeNotify(cb));
      return () => {
        subscriptions.forEach((subscription) => subscription.dispose());
      };
    },
    getSnapshot,
    getSnapshot,
  );
};
