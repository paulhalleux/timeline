import type { Disposable } from "@ptl/store";

/**
 * Versioned opaque record stored by a {@link PersistenceAdapter}.
 *
 * Adapters preserve the record but do not interpret its value or perform
 * migrations. Callers should treat returned records as immutable.
 *
 * @typeParam TValue - Persisted value shape.
 */
export interface PersistedRecord<TValue = unknown> {
  /** Schema version used to interpret and migrate {@link PersistedRecord.value}. */
  readonly version: number;

  /** Opaque persisted value owned by a persistence definition. */
  readonly value: TValue;

  /** Optional backend revision used for optimistic concurrency checks. */
  readonly revision?: string;

  /** Optional Unix timestamp in milliseconds for diagnostics. */
  readonly updatedAt?: number;

  /** Optional small diagnostic metadata map, not a substitute for persisted state. */
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/** Options shared by asynchronous persistence read and removal operations. */
export interface PersistenceReadOptions {
  /** Signal used to cancel the operation where supported by the adapter. */
  readonly signal?: AbortSignal;
}

/** Options for an asynchronous persistence write. */
export interface PersistenceWriteOptions extends PersistenceReadOptions {
  /**
   * Revision that must match the backend's current revision.
   *
   * Revision-capable adapters reject stale values with
   * {@link PersistenceConflictError}.
   */
  readonly expectedRevision?: string;
}

/**
 * Declares optional behavior supported by a persistence adapter.
 */
export interface PersistenceAdapterCapabilities {
  /** Whether optimistic revision checks are supported. */
  readonly revisions: boolean;

  /** Whether backend change subscriptions are supported. */
  readonly subscriptions: boolean;

  /** Whether a single record write is committed atomically by the backend. */
  readonly atomicWrite: boolean;
}

/**
 * Minimal asynchronous key-value persistence backend.
 *
 * Adapters store opaque versioned records. They do not serialize store state,
 * perform migrations, schedule writes, select keys, or merge conflicts.
 * Implementations may target memory, browser storage, IndexedDB, filesystems,
 * remote services, or other backends.
 */
export interface PersistenceAdapter {
  /** Optional capability declaration for backend-specific features. */
  readonly capabilities?: PersistenceAdapterCapabilities;

  /**
   * Reads a record by key.
   *
   * @typeParam TValue - Expected persisted value shape.
   * @param key - Opaque backend key.
   * @param options - Optional cancellation options.
   * @returns The stored record, or `undefined` when the key is missing.
   */
  read<TValue = unknown>(
    key: string,
    options?: PersistenceReadOptions,
  ): Promise<PersistedRecord<TValue> | undefined>;

  /**
   * Writes or replaces a record by key.
   *
   * @typeParam TValue - Persisted value shape.
   * @param key - Opaque backend key.
   * @param record - Versioned record to store.
   * @param options - Optional revision and cancellation options.
   * @throws {@link PersistenceConflictError} When a supported revision check fails.
   */
  write<TValue = unknown>(
    key: string,
    record: PersistedRecord<TValue>,
    options?: PersistenceWriteOptions,
  ): Promise<void>;

  /**
   * Removes a record if it exists.
   *
   * @param key - Opaque backend key.
   * @param options - Optional cancellation options.
   */
  remove(key: string, options?: PersistenceReadOptions): Promise<void>;

  /**
   * Checks whether a record exists without reading its value.
   *
   * @param key - Opaque backend key.
   * @param options - Optional cancellation options.
   * @returns Whether the key exists.
   */
  has?(key: string, options?: PersistenceReadOptions): Promise<boolean>;

  /**
   * Observes backend changes for one key.
   *
   * Notifications represent persisted backend changes, not live store updates.
   *
   * @typeParam TValue - Persisted value shape.
   * @param key - Opaque backend key.
   * @param listener - Callback receiving the new record or `undefined` after removal.
   * @returns A disposable backend subscription.
   */
  subscribe?<TValue = unknown>(
    key: string,
    listener: (record: PersistedRecord<TValue> | undefined) => void,
  ): Disposable;
}
