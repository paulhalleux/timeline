import { describe, expect, test } from "bun:test";

import { createStore, createTransactionCoordinator } from "./index";

describe("transaction coordinator", () => {
  test("flushes dirty stores once in first-dirty order", () => {
    const coordinator = createTransactionCoordinator();
    const first = createStore({ value: 0 }, { coordinator });
    const second = createStore({ value: 0 }, { coordinator });
    const events: string[] = [];

    first.subscribe(() => events.push("first"));
    second.subscribe(() => events.push("second"));

    coordinator.run(() => {
      second.set({ value: 1 });
      first.set({ value: 1 });
      second.set({ value: 2 });

      expect(first.get().value).toBe(1);
      expect(second.get().value).toBe(2);
      expect(events).toEqual([]);
    });

    expect(events).toEqual(["second", "first"]);
  });

  test("supports nested runs and preserves return values", () => {
    const coordinator = createTransactionCoordinator();
    const store = createStore({ value: 0 }, { coordinator });
    const changes: Array<[number, number]> = [];
    store.subscribe((next, previous) => changes.push([previous.value, next.value]));

    const result = coordinator.run(() => {
      store.set({ value: 1 });
      coordinator.run(() => {
        store.set({ value: 2 });
      });
      return "done";
    });

    expect(result).toBe("done");
    expect(changes).toEqual([[0, 2]]);
  });

  test("combines local and coordinated transactions", () => {
    const coordinator = createTransactionCoordinator();
    const store = createStore({ value: 0 }, { coordinator });
    const changes: Array<[number, number]> = [];
    store.subscribe((next, previous) => changes.push([previous.value, next.value]));

    coordinator.run(() => {
      store.transaction(() => {
        store.set({ value: 1 });
        store.set({ value: 2 });
      });
      store.set({ value: 3 });
    });

    expect(changes).toEqual([[0, 3]]);
  });

  test("supports a coordinated transaction inside a local transaction", () => {
    const coordinator = createTransactionCoordinator();
    const first = createStore({ value: 0 }, { coordinator });
    const second = createStore({ value: 0 }, { coordinator });
    const events: string[] = [];

    first.subscribe(() => events.push("first"));
    second.subscribe(() => events.push("second"));

    first.transaction(() => {
      coordinator.run(() => {
        first.set({ value: 1 });
        second.set({ value: 1 });
      });
      first.set({ value: 2 });
    });

    expect(events).toEqual(["second", "first"]);
  });

  test("suppresses stores with no final change and selectors see final values", () => {
    const coordinator = createTransactionCoordinator();
    const initial = { count: 0, label: "idle" };
    const store = createStore(initial, { coordinator });
    const selected: Array<[number, number]> = [];
    let notifications = 0;

    store.subscribeNotify(() => {
      notifications += 1;
    });
    store.subscribeSelector(
      (state) => state.count,
      (next, previous) => selected.push([previous, next]),
    );

    coordinator.run(() => {
      store.set({ count: 1, label: "working" });
      store.set(initial);
    });

    expect(notifications).toBe(0);

    coordinator.run(() => {
      store.set({ count: 1, label: "working" });
      store.set({ count: 2, label: "ready" });
    });

    expect(selected).toEqual([[0, 2]]);
  });

  test("flushes applied writes and rethrows callback errors", () => {
    const coordinator = createTransactionCoordinator();
    const store = createStore({ value: 0 }, { coordinator });
    const changes: Array<[number, number]> = [];
    store.subscribe((next, previous) => changes.push([previous.value, next.value]));

    expect(() =>
      coordinator.run(() => {
        store.set({ value: 1 });
        throw new Error("coordinator failed");
      }),
    ).toThrow("coordinator failed");

    expect(changes).toEqual([[0, 1]]);
  });

  test("skips disposed participants", () => {
    const coordinator = createTransactionCoordinator();
    const store = createStore({ value: 0 }, { coordinator });
    let notifications = 0;
    store.subscribeNotify(() => {
      notifications += 1;
    });

    coordinator.run(() => {
      store.set({ value: 1 });
      store.dispose();
    });

    expect(notifications).toBe(0);
  });

  test("processes reentrant writes in a later deterministic pass", () => {
    const coordinator = createTransactionCoordinator();
    const first = createStore({ value: 0 }, { coordinator });
    const second = createStore({ value: 0 }, { coordinator });
    const events: string[] = [];

    first.subscribe(() => {
      events.push(`first:${first.get().value}`);
      if (first.get().value === 1) {
        second.set({ value: 2 });
      }
    });
    second.subscribe(() => events.push(`second:${second.get().value}`));

    coordinator.run(() => {
      first.set({ value: 1 });
      second.set({ value: 1 });
    });

    expect(events).toEqual(["first:1", "second:2"]);
  });

  test("queues a flushed store again when its listener writes", () => {
    const coordinator = createTransactionCoordinator();
    const store = createStore({ value: 0 }, { coordinator });
    const events: number[] = [];

    store.subscribe((next) => {
      events.push(next.value);
      if (next.value === 1) {
        store.set({ value: 2 });
      }
    });

    coordinator.run(() => {
      store.set({ value: 1 });
    });

    expect(events).toEqual([1, 2]);
  });
});
