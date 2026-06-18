import type { WritableDraft } from "immer";

import type { Disposable } from "./disposable";
import type { TransactionCoordinator } from "./transaction-coordinator";

/**
 * Receives a committed store change.
 *
 * @typeParam TState - State snapshot type.
 * @param nextState - Final snapshot after the committed change.
 * @param previousState - Snapshot before the committed change or transaction.
 */
export type StoreListener<TState> = (nextState: TState, previousState: TState) => void;

/**
 * Configures a selector subscription.
 *
 * @typeParam TSelected - Value returned by the selector.
 */
export interface SelectorSubscriptionOptions<TSelected> {
  /**
   * Determines whether two selected values are equivalent.
   *
   * @defaultValue {@link Object.is}
   */
  equality?: (left: TSelected, right: TSelected) => boolean;

  /**
   * Calls the listener during subscription with the initial selected value as
   * both its `next` and `previous` arguments.
   *
   * @defaultValue false
   */
  fireImmediately?: boolean;
}

/**
 * Read-only observable view of a state snapshot.
 *
 * Store snapshots should be treated as immutable. This interface intentionally
 * excludes mutation and transaction methods, making it suitable for sharing
 * across package or domain boundaries.
 *
 * @typeParam TState - State snapshot type.
 */
export interface ReadonlyStore<TState> {
  /**
   * Returns the current state snapshot.
   *
   * Reads remain available after the owning store has been disposed.
   */
  get(): TState;

  /**
   * Applies a selector to the current state without creating a subscription.
   *
   * @typeParam TResult - Selected result type.
   * @param selector - Function that derives a value from the current snapshot.
   * @returns The selector result.
   */
  select<TResult>(selector: (state: TState) => TResult): TResult;

  /**
   * Subscribes to committed full-state changes.
   *
   * The listener is not called immediately. Local and coordinated transactions
   * deliver at most one callback containing the pre-transaction and final
   * snapshots.
   *
   * @param listener - Callback receiving the next and previous snapshots.
   * @returns An idempotent subscription disposable.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  subscribe(listener: StoreListener<TState>): Disposable;

  /**
   * Subscribes to changes in a selected value.
   *
   * The selector is evaluated once during subscription and once per committed
   * store notification. The listener runs only when the selected value changes
   * according to the configured equality function.
   *
   * @typeParam TSelected - Selected value type.
   * @param selector - Function that selects a value from the state.
   * @param listener - Callback receiving the next and previous selected values.
   * @param options - Equality and immediate-notification options.
   * @returns An idempotent subscription disposable.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  subscribeSelector<TSelected>(
    selector: (state: TState) => TSelected,
    listener: (next: TSelected, previous: TSelected) => void,
    options?: SelectorSubscriptionOptions<TSelected>,
  ): Disposable;

  /**
   * Subscribes to notification-only store changes.
   *
   * This form is intended for external-store adapters that read the current
   * snapshot separately with {@link ReadonlyStore.get}. It is not called
   * immediately.
   *
   * @param listener - Callback invoked after each committed change.
   * @returns An idempotent subscription disposable.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  subscribeNotify(listener: () => void): Disposable;
}

/**
 * Mutable store with Immer updates, batching, and deterministic disposal.
 *
 * @typeParam TState - State snapshot type.
 */
export interface WritableStore<TState> extends ReadonlyStore<TState>, Disposable {
  /**
   * Replaces the current snapshot.
   *
   * The write is ignored when the configured root equality function considers
   * the current and next snapshots equal.
   *
   * @param nextState - Replacement snapshot.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  set(nextState: TState): void;

  /**
   * Produces a new snapshot using an Immer draft.
   *
   * A recipe that makes no changes preserves the root reference and does not
   * notify subscribers.
   *
   * @param updater - Synchronous recipe that mutates the provided draft.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  update(updater: (draft: WritableDraft<TState>) => void): void;

  /**
   * Batches synchronous writes into one committed notification.
   *
   * Transactions may be nested. Applied writes are retained when the callback
   * throws; transactions provide notification batching, not rollback.
   *
   * @typeParam TResult - Callback return type.
   * @param callback - Synchronous callback containing store writes.
   * @returns The callback result.
   * @throws Re-throws callback or notification errors.
   * @throws {@link StoreDisposedError} If the store has been disposed.
   */
  transaction<TResult>(callback: () => TResult): TResult;

  /**
   * Returns the cached read-only façade for this store.
   *
   * Repeated calls return the same object and share the source store's current
   * snapshot and subscription machinery.
   */
  readonly(): ReadonlyStore<TState>;
}

/**
 * Configures a writable store.
 *
 * @typeParam TState - State snapshot type.
 */
export interface StoreOptions<TState> {
  /**
   * Optional coordinator used to batch notifications across multiple stores.
   */
  coordinator?: TransactionCoordinator;

  /**
   * Determines whether root snapshots are equivalent.
   *
   * @defaultValue {@link Object.is}
   */
  equality?: (left: TState, right: TState) => boolean;

  /**
   * Optional debug name included in lifecycle error messages.
   */
  name?: string;
}
