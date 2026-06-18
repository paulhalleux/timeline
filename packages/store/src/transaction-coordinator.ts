const transactionCoordinatorBrand: unique symbol = Symbol("TransactionCoordinator");

/**
 * Coordinates synchronous notification batching across independent stores.
 *
 * Stores opt in through {@link StoreOptions.coordinator}. Writes update each
 * store immediately, while notifications are deferred until the outermost
 * {@link TransactionCoordinator.run} call completes.
 */
export interface TransactionCoordinator {
  /**
   * Whether a coordinated transaction or coordinator flush is currently active.
   */
  readonly active: boolean;

  /**
   * Runs a synchronous coordinated transaction.
   *
   * Nested calls are supported. Dirty stores flush in first-dirty order when
   * the outermost call unwinds. Applied writes are retained if the callback
   * throws, then all dirty stores are flushed before the original error is
   * rethrown.
   *
   * @typeParam TResult - Callback return type.
   * @param callback - Synchronous callback containing writes to participating stores.
   * @returns The callback result.
   * @throws Re-throws callback or participant-notification errors.
   */
  run<TResult>(callback: () => TResult): TResult;

  /** @internal Nominal brand preventing arbitrary structural implementations. */
  readonly [transactionCoordinatorBrand]: true;
}

/**
 * Internal notification hook implemented by stores that join a coordinator.
 *
 * @internal
 */
export interface TransactionParticipant {
  /** Flushes the participant's pending committed notification, if any. */
  flushPendingNotification(): void;
}

interface CoordinatorState {
  depth: number;
  flushing: boolean;
  pending: Set<TransactionParticipant>;
  queue: TransactionParticipant[];
}

const coordinatorStates = new WeakMap<TransactionCoordinator, CoordinatorState>();

const getCoordinatorState = (coordinator: TransactionCoordinator): CoordinatorState => {
  const state = coordinatorStates.get(coordinator);
  if (!state) {
    throw new TypeError("Unknown transaction coordinator");
  }
  return state;
};

const flush = (state: CoordinatorState): void => {
  if (state.flushing) return;

  state.flushing = true;
  let firstError: unknown;

  try {
    while (state.queue.length > 0) {
      const queue = state.queue;
      state.queue = [];

      for (const participant of queue) {
        if (!state.pending.delete(participant)) continue;

        try {
          participant.flushPendingNotification();
        } catch (error) {
          firstError ??= error;
        }
      }
    }
  } finally {
    state.flushing = false;
  }

  if (firstError !== undefined) {
    throw firstError;
  }
};

/**
 * Creates an independent multi-store transaction coordinator.
 *
 * Coordinators are not global singletons; multiple unrelated coordinators may
 * coexist. The coordinator owns no external resources and does not require
 * disposal.
 *
 * @returns A transaction coordinator with deterministic first-dirty ordering.
 */
export const createTransactionCoordinator = (): TransactionCoordinator => {
  const state: CoordinatorState = {
    depth: 0,
    flushing: false,
    pending: new Set(),
    queue: [],
  };

  const coordinator: TransactionCoordinator = {
    get active() {
      return state.depth > 0 || state.flushing;
    },

    run<TResult>(callback: () => TResult): TResult {
      state.depth += 1;

      let result!: TResult;
      let callbackFailed = false;
      let callbackError: unknown;

      try {
        result = callback();
      } catch (error) {
        callbackFailed = true;
        callbackError = error;
      }

      state.depth -= 1;

      let flushFailed = false;
      let flushError: unknown;

      if (state.depth === 0) {
        try {
          flush(state);
        } catch (error) {
          flushFailed = true;
          flushError = error;
        }
      }

      if (callbackFailed) throw callbackError;
      if (flushFailed) throw flushError;
      return result;
    },

    [transactionCoordinatorBrand]: true,
  };

  coordinatorStates.set(coordinator, state);
  return coordinator;
};

/**
 * Adds a participant to the current coordinator flush in first-dirty order.
 *
 * A participant already pending in the current pass is not added twice.
 *
 * @internal
 */
export const enqueueTransactionParticipant = (
  coordinator: TransactionCoordinator,
  participant: TransactionParticipant,
): void => {
  const state = getCoordinatorState(coordinator);
  if (state.pending.has(participant)) return;

  state.pending.add(participant);
  state.queue.push(participant);
};

/**
 * Removes a participant from pending coordinator work.
 *
 * Used when a store is disposed before a coordinated transaction flushes.
 *
 * @internal
 */
export const removeTransactionParticipant = (
  coordinator: TransactionCoordinator,
  participant: TransactionParticipant,
): void => {
  getCoordinatorState(coordinator).pending.delete(participant);
};
