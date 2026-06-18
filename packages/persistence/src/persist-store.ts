import { createStore, type Disposable, type ReadonlyStore, type WritableStore } from "@ptl/store";

import type { PersistedRecord, PersistenceAdapter, PersistenceReadOptions } from "./contracts";
import { deserializePersistedRecord, type PersistenceDefinition } from "./definition";
import {
  PersistenceMigrationError,
  PersistenceValidationError,
  PersistenceVersionError,
} from "./errors";

/**
 * Operation that failed while hydrating or saving a persisted store.
 */
export type PersistenceOperation =
  | "read"
  | "migrate"
  | "validate"
  | "deserialize"
  | "serialize"
  | "write"
  | "remove";

/**
 * Observable lifecycle state of a persistence controller.
 */
export type PersistenceStatus =
  | {
      /** The controller has not hydrated or saved yet. */
      readonly phase: "idle";
      /** Whether live state differs from the last successful persisted snapshot. */
      readonly dirty: boolean;
    }
  | {
      /** A persisted record is being read and converted to live state. */
      readonly phase: "hydrating";
      /** Whether live state changed after the last successful persistence operation. */
      readonly dirty: boolean;
    }
  | {
      /** The controller is ready and no persistence operation is active. */
      readonly phase: "ready";
      /** Whether live state differs from the last successful persisted snapshot. */
      readonly dirty: boolean;
      /** Completion time of the last successful hydration, in Unix milliseconds. */
      readonly hydratedAt?: number;
      /** Completion time of the last successful write, in Unix milliseconds. */
      readonly savedAt?: number;
    }
  | {
      /** Live state is being serialized or written. */
      readonly phase: "saving";
      /** Whether a write is still required after the active write completes. */
      readonly dirty: boolean;
      /** Completion time of the previous successful write, in Unix milliseconds. */
      readonly savedAt?: number;
    }
  | {
      /** The last persistence operation failed. */
      readonly phase: "error";
      /** Whether live state still requires persistence. */
      readonly dirty: boolean;
      /** Stage that produced the error. */
      readonly operation: PersistenceOperation;
      /** Original operation error. */
      readonly error: unknown;
    };

/**
 * Generic policy for applying hydrated state to current live state.
 *
 * @typeParam TState - Live store state type.
 */
export type HydrationPolicy<TState> =
  | {
      /** Replace the complete live snapshot with hydrated state. */
      readonly mode: "replace";
    }
  | {
      /** Combine current and hydrated snapshots with a caller-provided function. */
      readonly mode: "merge";
      /**
       * Produces the snapshot applied during hydration.
       *
       * @param current - Current live state.
       * @param hydrated - State reconstructed from the persisted record.
       * @returns The state to apply to the store.
       */
      merge(current: TState, hydrated: TState): TState;
    };

/**
 * Scheduling policy for writes triggered by committed store changes.
 */
export type PersistenceWritePolicy =
  | {
      /** Write only when {@link PersistenceController.flush} is called. */
      readonly mode: "manual";
    }
  | {
      /** Start a write after every committed change, coalescing active writes. */
      readonly mode: "immediate";
    }
  | {
      /** Write after changes have remained quiet for the configured delay. */
      readonly mode: "debounce";
      /** Non-negative quiet period in milliseconds. */
      readonly delayMs: number;
    }
  | {
      /** Write at most once per configured interval while changes continue. */
      readonly mode: "throttle";
      /** Non-negative throttle interval in milliseconds. */
      readonly intervalMs: number;
    };

/**
 * Configures persistence for an existing writable store.
 *
 * @typeParam TState - Live store state type.
 * @typeParam TPersisted - Persisted representation type.
 */
export interface PersistStoreOptions<TState, TPersisted> {
  /** Backend used to read and write opaque records. */
  readonly adapter: PersistenceAdapter;
  /** Serialization and versioning policy for the store state. */
  readonly definition: PersistenceDefinition<TState, TPersisted>;
  /**
   * Automatic write scheduling policy.
   *
   * @defaultValue `{ mode: "manual" }`
   */
  readonly write?: PersistenceWritePolicy;
  /**
   * Policy used to apply successfully hydrated state.
   *
   * @defaultValue `{ mode: "replace" }`
   */
  readonly hydrate?: HydrationPolicy<TState>;
}

/**
 * Options for explicitly closing a persistence controller.
 */
export interface PersistenceCloseOptions extends PersistenceReadOptions {
  /**
   * Whether to persist pending live changes before disposing the controller.
   *
   * @defaultValue false
   */
  readonly flush?: boolean;
}

/**
 * Coordinates hydration, dirty tracking, write scheduling, and cleanup for one store.
 *
 */
export interface PersistenceController extends Disposable {
  /** Read-only observable lifecycle status. */
  readonly status: ReadonlyStore<PersistenceStatus>;

  /**
   * Reads and applies persisted state.
   *
   * Hydration is single-shot. Concurrent calls share the same promise; calls
   * after a completed attempt reject. A live write during hydration rejects the
   * hydration rather than silently overwriting the newer state.
   *
   * @param options - Optional cancellation options passed to the adapter.
   */
  hydrate(options?: PersistenceReadOptions): Promise<void>;

  /**
   * Persists the latest dirty snapshot.
   *
   * Concurrent calls share one write loop. If live state changes during a
   * write, the loop writes the latest snapshot before resolving.
   *
   * @param options - Optional cancellation options passed to the adapter.
   */
  flush(options?: PersistenceReadOptions): Promise<void>;

  /**
   * Removes the persisted record without resetting live state.
   *
   * The live state is marked dirty so a later explicit flush can recreate the
   * record. Automatic scheduling is not triggered by `clear()`.
   *
   * @param options - Optional cancellation options passed to the adapter.
   */
  clear(options?: PersistenceReadOptions): Promise<void>;

  /**
   * Optionally flushes pending changes, then disposes the controller.
   *
   * @param options - Flush and cancellation options.
   */
  close(options?: PersistenceCloseOptions): Promise<void>;
}

/**
 * Indicates that live state changed while hydration was in progress.
 */
export class PersistenceHydrationRaceError extends Error {
  /** Persistence key whose hydration raced with a live write. */
  readonly key: string;

  /**
   * @param key - Persistence key being hydrated.
   */
  constructor(key: string) {
    super(`Store state changed while hydrating persistence key "${key}"`);
    this.name = "PersistenceHydrationRaceError";
    this.key = key;
  }
}

/**
 * Indicates that a persistence controller operation was attempted after disposal.
 */
export class PersistenceControllerDisposedError extends Error {
  /** Persistence key owned by the disposed controller. */
  readonly key: string;

  /**
   * @param key - Persistence key owned by the controller.
   */
  constructor(key: string) {
    super(`Persistence controller for key "${key}" has been disposed`);
    this.name = "PersistenceControllerDisposedError";
    this.key = key;
  }
}

const operationForHydrationError = (error: unknown): PersistenceOperation => {
  if (error instanceof PersistenceMigrationError) return "migrate";
  if (error instanceof PersistenceValidationError) return "validate";
  if (error instanceof PersistenceVersionError) return "migrate";
  return "deserialize";
};

const validateWritePolicy = (policy: PersistenceWritePolicy): void => {
  if (policy.mode === "debounce" && (!Number.isFinite(policy.delayMs) || policy.delayMs < 0)) {
    throw new TypeError("Persistence debounce delay must be a non-negative finite number");
  }
  if (
    policy.mode === "throttle" &&
    (!Number.isFinite(policy.intervalMs) || policy.intervalMs < 0)
  ) {
    throw new TypeError("Persistence throttle interval must be a non-negative finite number");
  }
};

/**
 * Connects an existing writable store to a persistence definition and adapter.
 *
 * The returned controller is independent from the store's core implementation;
 * disposing it stops persistence without disposing the live store.
 *
 * @typeParam TState - Live store state type.
 * @typeParam TPersisted - Persisted representation type.
 * @param store - Writable store to hydrate and observe.
 * @param options - Adapter, definition, hydration, and write-policy options.
 * @returns A persistence controller with observable status.
 */
export const persistStore = <TState, TPersisted>(
  store: WritableStore<TState>,
  options: PersistStoreOptions<TState, TPersisted>,
): PersistenceController => {
  const writePolicy = options.write ?? { mode: "manual" };
  const hydrationPolicy = options.hydrate ?? { mode: "replace" };
  validateWritePolicy(writePolicy);

  const statusStore = createStore<PersistenceStatus>({
    phase: "idle",
    dirty: false,
  });
  const status = statusStore.readonly();

  let dirty = false;
  let localRevision = 0;
  let disposed = false;
  let suppressStoreTracking = false;
  let hydrateStarted = false;
  let hydrationPromise: Promise<void> | undefined;
  let flushPromise: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hydratedAt: number | undefined;
  let savedAt: number | undefined;

  const assertActive = () => {
    if (disposed) {
      throw new PersistenceControllerDisposedError(options.definition.key);
    }
  };

  const setReadyStatus = () => {
    statusStore.set({
      phase: "ready",
      dirty,
      ...(hydratedAt === undefined ? {} : { hydratedAt }),
      ...(savedAt === undefined ? {} : { savedAt }),
    });
  };

  const setErrorStatus = (operation: PersistenceOperation, error: unknown) => {
    statusStore.set({
      phase: "error",
      dirty,
      operation,
      error,
    });
  };

  const cancelTimer = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
  };

  const runAutomaticFlush = () => {
    void flush().catch(() => {
      // Errors are exposed through the status store and explicit flush calls.
    });
  };

  const scheduleAutomaticWrite = () => {
    if (disposed || writePolicy.mode === "manual") return;

    if (writePolicy.mode === "immediate") {
      runAutomaticFlush();
      return;
    }

    if (writePolicy.mode === "debounce") {
      cancelTimer();
      timer = setTimeout(() => {
        timer = undefined;
        runAutomaticFlush();
      }, writePolicy.delayMs);
      return;
    }

    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      runAutomaticFlush();
    }, writePolicy.intervalMs);
  };

  const storeSubscription = store.subscribe(() => {
    if (suppressStoreTracking || disposed) return;
    localRevision += 1;
    dirty = true;

    const currentStatus = statusStore.get();
    statusStore.set({
      ...currentStatus,
      dirty: true,
    });
    scheduleAutomaticWrite();
  });

  const hydrate = (readOptions: PersistenceReadOptions = {}): Promise<void> => {
    assertActive();
    if (hydrationPromise) return hydrationPromise;
    if (hydrateStarted) {
      return Promise.reject(
        new Error(`Persistence key "${options.definition.key}" has already been hydrated`),
      );
    }

    hydrateStarted = true;
    const startRevision = localRevision;
    statusStore.set({ phase: "hydrating", dirty });

    hydrationPromise = (async () => {
      try {
        let record: PersistedRecord | undefined;
        try {
          record = await options.adapter.read(options.definition.key, readOptions);
        } catch (error) {
          setErrorStatus("read", error);
          throw error;
        }

        if (localRevision !== startRevision) {
          const error = new PersistenceHydrationRaceError(options.definition.key);
          setErrorStatus("read", error);
          throw error;
        }

        if (record !== undefined) {
          let hydratedState: TState;
          try {
            hydratedState = await deserializePersistedRecord(options.definition, record);
          } catch (error) {
            setErrorStatus(operationForHydrationError(error), error);
            throw error;
          }

          if (localRevision !== startRevision) {
            const error = new PersistenceHydrationRaceError(options.definition.key);
            setErrorStatus("deserialize", error);
            throw error;
          }

          suppressStoreTracking = true;
          try {
            store.transaction(() => {
              const nextState =
                hydrationPolicy.mode === "merge"
                  ? hydrationPolicy.merge(store.get(), hydratedState)
                  : hydratedState;
              store.set(nextState);
            });
          } finally {
            suppressStoreTracking = false;
          }
        }

        dirty = false;
        hydratedAt = Date.now();
        setReadyStatus();
      } finally {
        hydrationPromise = undefined;
      }
    })();

    return hydrationPromise;
  };

  const flush = (readOptions: PersistenceReadOptions = {}): Promise<void> => {
    assertActive();
    cancelTimer();
    if (flushPromise) return flushPromise;
    if (!dirty) {
      setReadyStatus();
      return Promise.resolve();
    }

    flushPromise = (async () => {
      try {
        while (dirty) {
          const revisionToWrite = localRevision;
          const snapshot = store.get();
          let persistedValue: TPersisted;

          try {
            persistedValue = options.definition.serialize(snapshot);
          } catch (error) {
            setErrorStatus("serialize", error);
            throw error;
          }

          statusStore.set({
            phase: "saving",
            dirty: true,
            ...(savedAt === undefined ? {} : { savedAt }),
          });

          try {
            await options.adapter.write(
              options.definition.key,
              {
                version: options.definition.version,
                value: persistedValue,
              },
              readOptions,
            );
          } catch (error) {
            setErrorStatus("write", error);
            throw error;
          }

          savedAt = Date.now();
          if (localRevision === revisionToWrite) {
            dirty = false;
          }
        }

        setReadyStatus();
      } finally {
        flushPromise = undefined;
      }
    })();

    return flushPromise;
  };

  const clear = async (readOptions: PersistenceReadOptions = {}): Promise<void> => {
    assertActive();
    cancelTimer();
    if (flushPromise) {
      await flushPromise;
    }

    try {
      await options.adapter.remove(options.definition.key, readOptions);
    } catch (error) {
      setErrorStatus("remove", error);
      throw error;
    }

    dirty = true;
    setReadyStatus();
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelTimer();
    storeSubscription.dispose();
    statusStore.dispose();
  };

  const close = async (closeOptions: PersistenceCloseOptions = {}): Promise<void> => {
    assertActive();
    if (closeOptions.flush) {
      await flush({ signal: closeOptions.signal });
    }
    dispose();
  };

  return {
    status,
    hydrate,
    flush,
    clear,
    close,
    dispose,
  };
};
