import { createStore } from "./create-store";
import type { Disposable } from "./disposable";
import type { ReadonlyStore } from "./store-types";

export type StoreValue<TStore> = TStore extends ReadonlyStore<infer TValue> ? TValue : never;

export type StoreValues<TStores extends readonly ReadonlyStore<unknown>[]> = {
  [TIndex in keyof TStores]: StoreValue<TStores[TIndex]>;
};

export interface DerivedStoreOptions<TValue> {
  equality?: (left: TValue, right: TValue) => boolean;
  name?: string;
}

export interface DerivedStore<TValue> extends ReadonlyStore<TValue>, Disposable {}

export function createDerivedStore<TSource, TResult>(
  source: ReadonlyStore<TSource>,
  derive: (source: TSource) => TResult,
  options?: DerivedStoreOptions<TResult>,
): DerivedStore<TResult>;
export function createDerivedStore<
  const TSources extends readonly ReadonlyStore<unknown>[],
  TResult,
>(
  sources: TSources,
  derive: (...values: StoreValues<TSources>) => TResult,
  options?: DerivedStoreOptions<TResult>,
): DerivedStore<TResult>;
export function createDerivedStore<TResult>(
  sourceOrSources: ReadonlyStore<unknown> | readonly ReadonlyStore<unknown>[],
  derive: (...values: never[]) => TResult,
  options: DerivedStoreOptions<TResult> = {},
): DerivedStore<TResult> {
  const sources = Array.isArray(sourceOrSources) ? sourceOrSources : [sourceOrSources];
  const readSources = () => sources.map((source) => source.get());
  const deriveValue = () => derive(...(readSources() as never[]));
  const store = createStore(deriveValue(), options);

  const recalculate = () => {
    const nextValue = deriveValue();
    store.set(nextValue);
  };

  const sourceSubscriptions = sources.map((source) => source.subscribeNotify(recalculate));
  let disposed = false;

  return {
    get: store.get,
    select: store.select,
    subscribe: store.subscribe,
    subscribeSelector: store.subscribeSelector,
    subscribeNotify: store.subscribeNotify,
    dispose() {
      if (disposed) return;
      disposed = true;

      for (const subscription of sourceSubscriptions) {
        subscription.dispose();
      }
      store.dispose();
    },
  };
}
