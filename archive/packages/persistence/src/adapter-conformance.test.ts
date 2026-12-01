import { describe, expect, test } from "bun:test";

import type { PersistenceAdapter } from "./contracts";
import { PersistenceConflictError } from "./errors";

/**
 * Registers the common behavioral contract for a persistence adapter.
 *
 * Optional capability tests run only when the adapter advertises support.
 *
 * @param name - Adapter name used in the test group.
 * @param createAdapter - Factory returning a fresh adapter for each test.
 */
export const definePersistenceAdapterConformanceTests = (
  name: string,
  createAdapter: () => PersistenceAdapter,
): void => {
  describe(`${name} persistence adapter conformance`, () => {
    test("reads missing records", async () => {
      expect(await createAdapter().read("missing")).toBeUndefined();
    });

    test("writes, reads, overwrites, and removes records", async () => {
      const adapter = createAdapter();
      await adapter.write("key", { version: 1, value: "first" });
      expect(await adapter.read("key")).toMatchObject({
        version: 1,
        value: "first",
      });

      await adapter.write("key", { version: 2, value: "second" });
      expect(await adapter.read("key")).toMatchObject({
        version: 2,
        value: "second",
      });

      await adapter.remove("key");
      expect(await adapter.read("key")).toBeUndefined();
    });

    test("supports has when advertised", async () => {
      const adapter = createAdapter();
      if (!adapter.has) return;

      expect(await adapter.has("key")).toBe(false);
      await adapter.write("key", { version: 1, value: true });
      expect(await adapter.has("key")).toBe(true);
    });

    test("rejects already-aborted operations", async () => {
      const adapter = createAdapter();
      const controller = new AbortController();
      controller.abort();

      await expect(adapter.read("key", { signal: controller.signal })).rejects.toMatchObject({
        name: "AbortError",
      });
      await expect(
        adapter.write("key", { version: 1, value: true }, { signal: controller.signal }),
      ).rejects.toMatchObject({ name: "AbortError" });
      await expect(adapter.remove("key", { signal: controller.signal })).rejects.toMatchObject({
        name: "AbortError",
      });
    });

    test("supports subscriptions when advertised", async () => {
      const adapter = createAdapter();
      if (!adapter.subscribe) return;

      const values: unknown[] = [];
      const subscription = adapter.subscribe("key", (record) => {
        values.push(record?.value);
      });

      await adapter.write("key", { version: 1, value: "value" });
      await adapter.remove("key");
      subscription.dispose();
      await adapter.write("key", { version: 1, value: "ignored" });

      expect(values).toEqual(["value", undefined]);
    });

    test("supports revision conflicts when advertised", async () => {
      const adapter = createAdapter();
      if (!adapter.capabilities?.revisions) return;

      await adapter.write("key", { version: 1, value: "first" });
      const current = await adapter.read("key");
      await adapter.write(
        "key",
        { version: 1, value: "second" },
        { expectedRevision: current?.revision },
      );

      await expect(
        adapter.write(
          "key",
          { version: 1, value: "stale" },
          { expectedRevision: current?.revision },
        ),
      ).rejects.toBeInstanceOf(PersistenceConflictError);
    });

    test("does not expose mutable backend records", async () => {
      const adapter = createAdapter();
      const input = { version: 1, value: { count: 1 } };
      await adapter.write("key", input);
      input.value.count = 99;

      const first = await adapter.read<{ count: number }>("key");
      if (!first) throw new Error("Expected persisted record");
      first.value.count = 42;

      expect((await adapter.read<{ count: number }>("key"))?.value).toEqual({
        count: 1,
      });
    });
  });
};
