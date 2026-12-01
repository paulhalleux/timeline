import { describe, expect, test } from "bun:test";
import { createStore, disposable } from "@ptl/store";

import type { PersistedRecord, PersistenceAdapter } from "./contracts";
import {
  createPersistenceDefinition,
  persistStore,
  PersistenceControllerDisposedError,
  PersistenceHydrationRaceError,
} from "./index";

const deferred = <T>() => {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
};

const createTestAdapter = (initial?: PersistedRecord) => {
  let record = initial;
  let writes = 0;
  let removes = 0;
  let readGate: ReturnType<typeof deferred<PersistedRecord | undefined>> | undefined;
  let writeGate: ReturnType<typeof deferred<void>> | undefined;
  let writeError: unknown;

  const adapter: PersistenceAdapter = {
    async read<TValue = unknown>(_key: string, options?: { signal?: AbortSignal }) {
      if (options?.signal?.aborted) throw options.signal.reason;
      const result = readGate ? await readGate.promise : record;
      return result as PersistedRecord<TValue> | undefined;
    },
    async write(_key, next, options) {
      if (options?.signal?.aborted) throw options.signal.reason;
      writes += 1;
      if (writeError !== undefined) throw writeError;
      if (writeGate) await writeGate.promise;
      record = next;
    },
    async remove(_key, options) {
      if (options?.signal?.aborted) throw options.signal.reason;
      removes += 1;
      record = undefined;
    },
    subscribe() {
      return disposable(() => {});
    },
  };

  return {
    adapter,
    get record() {
      return record;
    },
    get removes() {
      return removes;
    },
    get writes() {
      return writes;
    },
    setReadGate(gate: ReturnType<typeof deferred<PersistedRecord | undefined>>) {
      readGate = gate;
    },
    setWriteGate(gate: ReturnType<typeof deferred<void>> | undefined) {
      writeGate = gate;
    },
    setWriteError(error: unknown) {
      writeError = error;
    },
  };
};

const counterDefinition = createPersistenceDefinition<{ count: number }>({
  key: "counter",
  version: 1,
  serialize: (state) => state,
  deserialize: (value) => value,
});

describe("persistStore", () => {
  test("hydrates a missing record without changing live state", async () => {
    const store = createStore({ count: 1 });
    const backend = createTestAdapter();
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    await persistence.hydrate();

    expect(store.get()).toEqual({ count: 1 });
    expect(persistence.status.get()).toMatchObject({
      phase: "ready",
      dirty: false,
    });
  });

  test("hydrates once with replace and merge policies", async () => {
    const replaceStore = createStore({ count: 1 });
    const backend = createTestAdapter({
      version: 1,
      value: { count: 4 },
    });
    const replace = persistStore(replaceStore, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });
    let notifications = 0;
    replaceStore.subscribeNotify(() => {
      notifications += 1;
    });

    const firstHydrate = replace.hydrate();
    expect(replace.hydrate()).toBe(firstHydrate);
    await firstHydrate;

    expect(replaceStore.get()).toEqual({ count: 4 });
    expect(notifications).toBe(1);
    await expect(replace.hydrate()).rejects.toThrow("already been hydrated");

    const mergeStore = createStore({ count: 2 });
    const merge = persistStore(mergeStore, {
      adapter: backend.adapter,
      definition: counterDefinition,
      hydrate: {
        mode: "merge",
        merge: (current, hydrated) => ({
          count: current.count + hydrated.count,
        }),
      },
    });
    await merge.hydrate();
    expect(mergeStore.get()).toEqual({ count: 6 });
  });

  test("leaves live state unchanged when hydration conversion fails", async () => {
    const failure = new Error("deserialize failed");
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "broken",
      version: 1,
      serialize: (state) => state,
      deserialize: () => {
        throw failure;
      },
    });
    const store = createStore({ count: 1 });
    const backend = createTestAdapter({
      version: 1,
      value: { count: 4 },
    });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition,
    });

    await expect(persistence.hydrate()).rejects.toBe(failure);

    expect(store.get()).toEqual({ count: 1 });
    expect(persistence.status.get()).toMatchObject({
      phase: "error",
      operation: "deserialize",
    });
  });

  test("rejects a live-state race during hydration", async () => {
    const gate = deferred<PersistedRecord | undefined>();
    const backend = createTestAdapter();
    backend.setReadGate(gate);
    const store = createStore({ count: 1 });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    const hydration = persistence.hydrate();
    store.set({ count: 2 });
    gate.resolve({ version: 1, value: { count: 4 } });

    await expect(hydration).rejects.toBeInstanceOf(PersistenceHydrationRaceError);
    expect(store.get()).toEqual({ count: 2 });
  });

  test("tracks dirtiness and flushes manually", async () => {
    const store = createStore({ count: 0 });
    const backend = createTestAdapter();
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    store.set({ count: 1 });
    expect(persistence.status.get().dirty).toBe(true);

    await persistence.flush();

    expect(backend.record).toEqual({
      version: 1,
      value: { count: 1 },
    });
    expect(persistence.status.get()).toMatchObject({
      phase: "ready",
      dirty: false,
    });
  });

  test("coalesces concurrent flushes and writes changes made during a write", async () => {
    const gate = deferred<void>();
    const backend = createTestAdapter();
    backend.setWriteGate(gate);
    const store = createStore({ count: 0 });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    store.set({ count: 1 });
    const firstFlush = persistence.flush();
    expect(persistence.flush()).toBe(firstFlush);
    await Promise.resolve();

    store.set({ count: 2 });
    gate.resolve();
    backend.setWriteGate(undefined);
    await firstFlush;

    expect(backend.writes).toBe(2);
    expect(backend.record?.value).toEqual({ count: 2 });
    expect(persistence.status.get().dirty).toBe(false);
  });

  test("keeps failed writes dirty and exposes serialization failures", async () => {
    const writeFailure = new Error("write failed");
    const backend = createTestAdapter();
    backend.setWriteError(writeFailure);
    const store = createStore({ count: 0 });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });
    store.set({ count: 1 });

    await expect(persistence.flush()).rejects.toBe(writeFailure);
    expect(persistence.status.get()).toMatchObject({
      phase: "error",
      dirty: true,
      operation: "write",
    });

    const serializationFailure = new Error("serialize failed");
    const brokenDefinition = createPersistenceDefinition<{ count: number }>({
      key: "broken",
      version: 1,
      serialize: () => {
        throw serializationFailure;
      },
      deserialize: (value) => value,
    });
    const brokenStore = createStore({ count: 0 });
    const broken = persistStore(brokenStore, {
      adapter: createTestAdapter().adapter,
      definition: brokenDefinition,
    });
    brokenStore.set({ count: 1 });
    await expect(broken.flush()).rejects.toBe(serializationFailure);
    expect(broken.status.get()).toMatchObject({
      phase: "error",
      operation: "serialize",
    });
  });

  test("supports immediate, debounce, and throttle scheduling", async () => {
    const immediateBackend = createTestAdapter();
    const immediateStore = createStore({ count: 0 });
    persistStore(immediateStore, {
      adapter: immediateBackend.adapter,
      definition: counterDefinition,
      write: { mode: "immediate" },
    });
    immediateStore.set({ count: 1 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(immediateBackend.writes).toBe(1);

    const debounceBackend = createTestAdapter();
    const debounceStore = createStore({ count: 0 });
    persistStore(debounceStore, {
      adapter: debounceBackend.adapter,
      definition: counterDefinition,
      write: { mode: "debounce", delayMs: 5 },
    });
    debounceStore.set({ count: 1 });
    debounceStore.set({ count: 2 });
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(debounceBackend.writes).toBe(1);

    const throttleBackend = createTestAdapter();
    const throttleStore = createStore({ count: 0 });
    persistStore(throttleStore, {
      adapter: throttleBackend.adapter,
      definition: counterDefinition,
      write: { mode: "throttle", intervalMs: 5 },
    });
    throttleStore.set({ count: 1 });
    throttleStore.set({ count: 2 });
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(throttleBackend.writes).toBe(1);
  });

  test("clears persisted data without resetting live state", async () => {
    const store = createStore({ count: 2 });
    const backend = createTestAdapter({
      version: 1,
      value: { count: 1 },
    });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    await persistence.clear();

    expect(backend.removes).toBe(1);
    expect(backend.record).toBeUndefined();
    expect(store.get()).toEqual({ count: 2 });
    expect(persistence.status.get().dirty).toBe(true);
  });

  test("cancels scheduled writes on disposal and supports explicit close flushing", async () => {
    const backend = createTestAdapter();
    const store = createStore({ count: 0 });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
      write: { mode: "debounce", delayMs: 5 },
    });
    store.set({ count: 1 });
    persistence.dispose();

    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(backend.writes).toBe(0);
    expect(() => persistence.flush()).toThrow(PersistenceControllerDisposedError);

    const closingBackend = createTestAdapter();
    const closingStore = createStore({ count: 0 });
    const closing = persistStore(closingStore, {
      adapter: closingBackend.adapter,
      definition: counterDefinition,
    });
    closingStore.set({ count: 2 });
    await closing.close({ flush: true });
    expect(closingBackend.record?.value).toEqual({ count: 2 });
    expect(() => closing.flush()).toThrow(PersistenceControllerDisposedError);
  });

  test("passes abort signals to adapter operations", async () => {
    const controller = new AbortController();
    const reason = new Error("aborted");
    controller.abort(reason);
    const backend = createTestAdapter();
    const store = createStore({ count: 0 });
    const persistence = persistStore(store, {
      adapter: backend.adapter,
      definition: counterDefinition,
    });

    expect(persistence.hydrate({ signal: controller.signal })).rejects.toBe(reason);
  });
});
