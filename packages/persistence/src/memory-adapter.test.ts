import { describe, expect, test } from "bun:test";

import { definePersistenceAdapterConformanceTests } from "./adapter-conformance.test";
import { createMemoryPersistenceAdapter, PersistenceConflictError } from "./index";

definePersistenceAdapterConformanceTests("memory", createMemoryPersistenceAdapter);

describe("memory persistence adapter", () => {
  test("clones initial records and assigns revisions", async () => {
    const initial = {
      version: 1,
      value: { count: 1 },
    };
    const adapter = createMemoryPersistenceAdapter({
      initialRecords: { counter: initial },
    });
    initial.value.count = 99;

    const record = await adapter.read<{ count: number }>("counter");
    expect(record?.value).toEqual({ count: 1 });
    expect(record?.revision).toBe("1");
  });

  test("supports explicitly unsafe clone-none mode", async () => {
    const input = {
      version: 1,
      value: { count: 1 },
    };
    const adapter = createMemoryPersistenceAdapter({ clone: "none" });
    await adapter.write("counter", input);
    input.value.count = 2;

    expect((await adapter.read<{ count: number }>("counter"))?.value.count).toBe(2);
  });

  test("assigns monotonically increasing revisions", async () => {
    const adapter = createMemoryPersistenceAdapter();
    await adapter.write("first", { version: 1, value: true });
    await adapter.write("second", { version: 1, value: true });
    await adapter.write("first", { version: 1, value: false });

    expect((await adapter.read("first"))?.revision).toBe("3");
    expect((await adapter.read("second"))?.revision).toBe("2");
  });

  test("includes isolated current state in revision conflicts", async () => {
    const adapter = createMemoryPersistenceAdapter();
    await adapter.write("key", { version: 1, value: { count: 1 } });

    const error = await adapter
      .write("key", { version: 1, value: { count: 2 } }, { expectedRevision: "stale" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PersistenceConflictError);
    expect(error).toMatchObject({
      key: "key",
      expectedRevision: "stale",
      actualRevision: "1",
    });
    if (!(error instanceof PersistenceConflictError) || !error.current) {
      throw new Error("Expected conflict with current record");
    }
    (error.current.value as { count: number }).count = 99;
    expect((await adapter.read<{ count: number }>("key"))?.value.count).toBe(1);
  });

  test("isolates subscription records and listener failures", async () => {
    const adapter = createMemoryPersistenceAdapter();
    const values: number[] = [];

    adapter.subscribe("key", () => {
      throw new Error("listener failed");
    });
    adapter.subscribe<{ count: number }>("key", (record) => {
      if (!record) return;
      values.push(record.value.count);
      record.value.count = 99;
    });

    await expect(
      adapter.write("key", { version: 1, value: { count: 1 } }),
    ).resolves.toBeUndefined();

    expect(values).toEqual([1]);
    expect((await adapter.read<{ count: number }>("key"))?.value.count).toBe(1);
  });

  test("returns isolated snapshots", async () => {
    const adapter = createMemoryPersistenceAdapter();
    await adapter.write("key", { version: 1, value: { count: 1 } });

    const snapshot = adapter.snapshot();
    const record = snapshot.get("key");
    if (!record) throw new Error("Expected snapshot record");
    (record.value as { count: number }).count = 99;
    (snapshot as Map<string, unknown>).delete("key");

    expect((await adapter.read<{ count: number }>("key"))?.value.count).toBe(1);
  });

  test("clears in insertion order and notifies each removed key", async () => {
    const adapter = createMemoryPersistenceAdapter();
    const events: string[] = [];
    adapter.subscribe("second", () => events.push("second"));
    adapter.subscribe("first", () => events.push("first"));

    await adapter.write("first", { version: 1, value: true });
    await adapter.write("second", { version: 1, value: true });
    events.length = 0;

    await adapter.clearAll();

    expect(events).toEqual(["first", "second"]);
    expect(adapter.snapshot().size).toBe(0);
  });

  test("keeps adapter instances independent", async () => {
    const first = createMemoryPersistenceAdapter();
    const second = createMemoryPersistenceAdapter();
    await first.write("key", { version: 1, value: true });

    expect(await second.read("key")).toBeUndefined();
  });
});
