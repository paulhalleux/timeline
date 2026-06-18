const transactionCoordinatorBrand: unique symbol = Symbol("TransactionCoordinator");

export interface TransactionCoordinator {
  readonly active: boolean;
  run<TResult>(callback: () => TResult): TResult;
  readonly [transactionCoordinatorBrand]: true;
}

export interface TransactionParticipant {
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

export const enqueueTransactionParticipant = (
  coordinator: TransactionCoordinator,
  participant: TransactionParticipant,
): void => {
  const state = getCoordinatorState(coordinator);
  if (state.pending.has(participant)) return;

  state.pending.add(participant);
  state.queue.push(participant);
};

export const removeTransactionParticipant = (
  coordinator: TransactionCoordinator,
  participant: TransactionParticipant,
): void => {
  getCoordinatorState(coordinator).pending.delete(participant);
};
