import { disposable, type Disposable } from "@ptl/store";

import type {
  PersistedRecord,
  PersistenceAdapter,
  PersistenceReadOptions,
  PersistenceWriteOptions,
} from "./contracts";
import { PersistenceConflictError } from "./errors";

/**
 * Configures an in-memory persistence adapter.
 */
export interface MemoryPersistenceAdapterOptions {
  /**
   * Records used to seed the adapter.
   *
   * Seed records are isolated according to {@link MemoryPersistenceAdapterOptions.clone}
   * and receive adapter-generated revisions.
   */
  readonly initialRecords?: Readonly<Record<string, PersistedRecord>>;

  /**
   * Record isolation strategy.
   *
   * `"structured"` clones records on input and output. `"none"` retains value
   * references and should be used only in controlled performance tests.
   *
   * @defaultValue `"structured"`
   */
  readonly clone?: "structured" | "none";
}

/**
 * Non-durable reference adapter backed by an in-memory map.
 *
 * The adapter supports optimistic revisions, backend subscriptions, atomic
 * single-key writes, snapshots, and deterministic clearing. Data is lost when
 * the adapter instance is discarded.
 */
export interface MemoryPersistenceAdapter extends PersistenceAdapter {
  /**
   * Observes changes to a key without firing immediately.
   *
   * The listener runs after successful writes and removals.
   */
  subscribe<TValue = unknown>(
    key: string,
    listener: (record: PersistedRecord<TValue> | undefined) => void,
  ): Disposable;

  /**
   * Returns an isolated inspection snapshot of all records.
   *
   * The returned map is not the adapter's internal map. In structured clone
   * mode, every record is cloned as well.
   */
  snapshot(): ReadonlyMap<string, PersistedRecord>;

  /**
   * Removes every record in insertion order.
   *
   * Subscribers receive one removal notification for each removed key.
   */
  clearAll(options?: PersistenceReadOptions): Promise<void>;
}

const throwIfAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) {
    throw signal.reason;
  }
};

/**
 * Creates an asynchronous in-memory persistence adapter.
 *
 * Although operations complete without external I/O, all CRUD methods return
 * promises so consumers do not depend on backend timing.
 *
 * @param options - Initial records and clone strategy.
 * @returns A new independent memory adapter.
 */
export const createMemoryPersistenceAdapter = (
  options: MemoryPersistenceAdapterOptions = {},
): MemoryPersistenceAdapter => {
  const cloneMode = options.clone ?? "structured";
  const records = new Map<string, PersistedRecord>();
  const listeners = new Map<string, Set<(record: PersistedRecord | undefined) => void>>();
  let revision = 0;

  const cloneRecord = <TValue>(record: PersistedRecord<TValue>): PersistedRecord<TValue> => {
    if (cloneMode === "none") return record;
    return structuredClone(record);
  };

  const nextRevision = (): string => {
    revision += 1;
    return String(revision);
  };

  const storeRecord = <TValue>(record: PersistedRecord<TValue>): PersistedRecord<TValue> => {
    return cloneRecord({
      ...record,
      revision: nextRevision(),
    });
  };

  const notify = (key: string, record: PersistedRecord | undefined): void => {
    const keyListeners = listeners.get(key);
    if (!keyListeners) return;

    for (const listener of Array.from(keyListeners)) {
      if (!keyListeners.has(listener)) continue;
      try {
        listener(record === undefined ? undefined : cloneRecord(record));
      } catch {
        // Backend listener failures are isolated from committed adapter state.
      }
    }
  };

  for (const [key, record] of Object.entries(options.initialRecords ?? {})) {
    records.set(key, storeRecord(record));
  }

  return {
    capabilities: {
      revisions: true,
      subscriptions: true,
      atomicWrite: true,
    },

    async read<TValue = unknown>(
      key: string,
      readOptions: PersistenceReadOptions = {},
    ): Promise<PersistedRecord<TValue> | undefined> {
      throwIfAborted(readOptions.signal);
      const record = records.get(key) as PersistedRecord<TValue> | undefined;
      return record === undefined ? undefined : cloneRecord(record);
    },

    async write<TValue = unknown>(
      key: string,
      record: PersistedRecord<TValue>,
      writeOptions: PersistenceWriteOptions = {},
    ): Promise<void> {
      throwIfAborted(writeOptions.signal);
      const current = records.get(key);

      if (
        writeOptions.expectedRevision !== undefined &&
        writeOptions.expectedRevision !== current?.revision
      ) {
        throw new PersistenceConflictError({
          key,
          expectedRevision: writeOptions.expectedRevision,
          actualRevision: current?.revision,
          current: current === undefined ? undefined : cloneRecord(current),
        });
      }

      const stored = storeRecord(record);
      records.set(key, stored);
      notify(key, stored);
    },

    async remove(key: string, readOptions: PersistenceReadOptions = {}): Promise<void> {
      throwIfAborted(readOptions.signal);
      if (!records.delete(key)) return;
      notify(key, undefined);
    },

    async has(key: string, readOptions: PersistenceReadOptions = {}): Promise<boolean> {
      throwIfAborted(readOptions.signal);
      return records.has(key);
    },

    subscribe<TValue = unknown>(
      key: string,
      listener: (record: PersistedRecord<TValue> | undefined) => void,
    ) {
      let keyListeners = listeners.get(key);
      if (!keyListeners) {
        keyListeners = new Set();
        listeners.set(key, keyListeners);
      }

      const erasedListener = listener as (record: PersistedRecord | undefined) => void;
      keyListeners.add(erasedListener);

      return disposable(() => {
        keyListeners.delete(erasedListener);
        if (keyListeners.size === 0) {
          listeners.delete(key);
        }
      });
    },

    snapshot(): ReadonlyMap<string, PersistedRecord> {
      return new Map(Array.from(records, ([key, record]) => [key, cloneRecord(record)]));
    },

    async clearAll(readOptions: PersistenceReadOptions = {}): Promise<void> {
      throwIfAborted(readOptions.signal);
      const keys = Array.from(records.keys());
      records.clear();

      for (const key of keys) {
        notify(key, undefined);
      }
    },
  };
};
