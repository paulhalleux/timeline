import { createStore } from "./create-store";
import type { Disposable } from "./disposable";
import type { ReadonlyStore } from "./store-types";

/**
 * Extracts the state value type from a read-only store.
 *
 * @typeParam TStore - Store type to inspect.
 */
export type StoreValue<TStore> = TStore extends ReadonlyStore<infer TValue> ? TValue : never;

/**
 * Maps a tuple of stores to a tuple of their state value types.
 *
 * @typeParam TStores - Read-only store tuple.
 */
export type StoreValues<TStores extends readonly ReadonlyStore<unknown>[]> = {
  [TIndex in keyof TStores]: StoreValue<TStores[TIndex]>;
};

/**
 * Configures a derived store.
 *
 * @typeParam TValue - Derived value type.
 */
export interface DerivedStoreOptions<TValue> {
  /**
   * Determines whether consecutive derived values are equivalent.
   *
   * @defaultValue {@link Object.is}
   */
  equality?: (left: TValue, right: TValue) => boolean;

  /** Optional debug name included in lifecycle error messages. */
  name?: string;
}

/**
 * Read-only store whose value is computed from one or more source stores.
 *
 * Derived stores subscribe eagerly to their sources and must be disposed to
 * release those subscriptions. Reads remain available after disposal, while
 * new subscriptions throw {@link StoreDisposedError}.
 *
 * @typeParam TValue - Derived value type.
 */
export interface DerivedStore<TValue> extends ReadonlyStore<TValue>, Disposable {}

/**
 * Creates an eagerly evaluated derived store from one source.
 *
 * The derivation runs once during creation and after each committed source
 * notification. A failed recalculation leaves the last successful value intact
 * and the source subscription active.
 *
 * @typeParam TSource - Source state type.
 * @typeParam TResult - Derived value type.
 * @param source - Source store.
 * @param derive - Function that computes the derived value.
 * @param options - Equality and debug-name options.
 * @returns A disposable read-only derived store.
 */
export function createDerivedStore<TSource, TResult>(
  source: ReadonlyStore<TSource>,
  derive: (source: TSource) => TResult,
  options?: DerivedStoreOptions<TResult>,
): DerivedStore<TResult>;

/**
 * Creates an eagerly evaluated derived store from a tuple of sources.
 *
 * Source values are passed to `derive` in tuple order. When source stores are
 * updated through a shared transaction coordinator, public derived
 * notifications observe only the final combination.
 *
 * @typeParam TSources - Tuple of source store types.
 * @typeParam TResult - Derived value type.
 * @param sources - Source stores in derivation argument order.
 * @param derive - Function receiving the current value of each source.
 * @param options - Equality and debug-name options.
 * @returns A disposable read-only derived store.
 */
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
