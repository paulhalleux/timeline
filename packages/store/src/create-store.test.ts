import { describe, expect, test } from "bun:test";

import { createStore, StoreDisposedError } from "./index";

describe("createStore", () => {
  test("reads, replaces, and updates state", () => {
    const initial = { count: 0 };
    const store = createStore(initial);

    expect(store.get()).toBe(initial);

    store.set({ count: 1 });
    expect(store.get()).toEqual({ count: 1 });

    store.update((state) => {
      state.count += 1;
    });
    expect(store.get()).toEqual({ count: 2 });
  });

  test("preserves the root reference for no-op updates", () => {
    const store = createStore({ count: 0 });
    const before = store.get();

    store.update(() => {});

    expect(store.get()).toBe(before);
  });

  test("uses reference equality by default", () => {
    const initial = { count: 0 };
    const store = createStore(initial);
    let notifications = 0;
    store.subscribeNotify(() => {
      notifications += 1;
    });

    store.set(initial);
    store.set({ count: 0 });

    expect(notifications).toBe(1);
  });

  test("supports custom root equality", () => {
    const store = createStore(
      { count: 0 },
      { equality: (left, right) => left.count === right.count },
    );
    let notifications = 0;
    store.subscribeNotify(() => {
      notifications += 1;
    });

    store.set({ count: 0 });
    store.set({ count: 1 });

    expect(notifications).toBe(1);
  });

  test("supports Map and Set updates", () => {
    const store = createStore({
      map: new Map([["one", 1]]),
      set: new Set(["one"]),
    });

    store.update((state) => {
      state.map.set("two", 2);
      state.set.add("two");
    });

    expect(store.get().map.get("two")).toBe(2);
    expect(store.get().set.has("two")).toBe(true);
  });

  test("provides a stable connected read-only view", () => {
    const store = createStore({ count: 0 });
    const view = store.readonly();

    expect(store.readonly()).toBe(view);
    store.update((state) => {
      state.count += 1;
    });
    expect(view.get().count).toBe(1);
    expect("set" in view).toBe(false);
  });

  test("uses explicit subscriptions with previous and next state", () => {
    const store = createStore({ count: 0 });
    const changes: Array<[number, number]> = [];
    let notifications = 0;

    const changeSubscription = store.subscribe((next, previous) => {
      changes.push([previous.count, next.count]);
    });
    const notifySubscription = store.subscribeNotify(() => {
      notifications += 1;
    });

    expect(changes).toEqual([]);
    store.set({ count: 1 });
    changeSubscription.dispose();
    notifySubscription.dispose();
    store.set({ count: 2 });

    expect(changes).toEqual([[0, 1]]);
    expect(notifications).toBe(1);
  });

  test("subscribes to selected values only when they change", () => {
    const store = createStore({ count: 0, label: "A" });
    const changes: Array<[number, number]> = [];

    store.subscribeSelector(
      (state) => state.count,
      (next, previous) => changes.push([previous, next]),
    );

    store.update((state) => {
      state.label = "B";
    });
    store.update((state) => {
      state.count += 1;
    });

    expect(changes).toEqual([[0, 1]]);
  });

  test("supports immediate selector subscriptions and custom equality", () => {
    const store = createStore({ items: [{ id: "one" }] });
    const changes: Array<[string[], string[]]> = [];

    store.subscribeSelector(
      (state) => state.items.map((item) => item.id),
      (next, previous) => changes.push([previous, next]),
      {
        equality: (left, right) =>
          left.length === right.length && left.every((value, index) => value === right[index]),
        fireImmediately: true,
      },
    );

    store.set({ items: [{ id: "one" }] });
    store.set({ items: [{ id: "one" }, { id: "two" }] });

    expect(changes).toEqual([
      [["one"], ["one"]],
      [["one"], ["one", "two"]],
    ]);
  });

  test("supports undefined selections", () => {
    const store = createStore<{ value?: number }>({});
    const changes: Array<[number | undefined, number | undefined]> = [];

    store.subscribeSelector(
      (state) => state.value,
      (next, previous) => changes.push([previous, next]),
    );

    store.set({ value: 1 });
    store.set({});

    expect(changes).toEqual([
      [undefined, 1],
      [1, undefined],
    ]);
  });

  test("recovers when a selector throws", () => {
    const store = createStore({ count: 0 });
    const changes: Array<[number, number]> = [];

    store.subscribeSelector(
      (state) => {
        if (state.count === 1) throw new Error("selector failed");
        return state.count;
      },
      (next, previous) => changes.push([previous, next]),
    );

    expect(() => store.set({ count: 1 })).toThrow("selector failed");
    expect(() => store.set({ count: 2 })).not.toThrow();
    expect(changes).toEqual([[0, 2]]);
  });

  test("batches writes in a transaction", () => {
    const store = createStore({ count: 0, label: "idle" });
    const changes: Array<[{ count: number; label: string }, { count: number; label: string }]> = [];
    store.subscribe((next, previous) => changes.push([previous, next]));

    const result = store.transaction(() => {
      store.update((state) => {
        state.count += 1;
      });
      expect(store.get().count).toBe(1);

      store.update((state) => {
        state.label = "ready";
      });

      return "committed";
    });

    expect(result).toBe("committed");
    expect(changes).toEqual([
      [
        { count: 0, label: "idle" },
        { count: 1, label: "ready" },
      ],
    ]);
  });

  test("supports nested transactions with one selector notification", () => {
    const store = createStore({ count: 0, label: "idle" });
    const selectedChanges: Array<[number, number]> = [];
    store.subscribeSelector(
      (state) => state.count,
      (next, previous) => selectedChanges.push([previous, next]),
    );

    store.transaction(() => {
      store.set({ count: 1, label: "working" });
      store.transaction(() => {
        store.set({ count: 2, label: "ready" });
      });
    });

    expect(selectedChanges).toEqual([[0, 2]]);
  });

  test("does not notify when a transaction ends at an equal state", () => {
    const initial = { count: 0 };
    const store = createStore(initial);
    let notifications = 0;
    store.subscribeNotify(() => {
      notifications += 1;
    });

    store.transaction(() => {
      store.set({ count: 1 });
      store.set(initial);
    });

    expect(notifications).toBe(0);
  });

  test("keeps writes and notifies once when a transaction throws", () => {
    const store = createStore({ count: 0 });
    const changes: Array<[number, number]> = [];
    store.subscribe((next, previous) => changes.push([previous.count, next.count]));

    expect(() =>
      store.transaction(() => {
        store.set({ count: 1 });
        throw new Error("transaction failed");
      }),
    ).toThrow("transaction failed");

    expect(store.get().count).toBe(1);
    expect(changes).toEqual([[0, 1]]);

    store.transaction(() => {
      store.set({ count: 2 });
    });
    expect(changes.at(-1)).toEqual([1, 2]);
  });

  test("queues a reentrant transaction for a later notification", () => {
    const store = createStore({ count: 0 });
    const changes: Array<[number, number]> = [];

    store.subscribe((next, previous) => {
      changes.push([previous.count, next.count]);
      if (next.count === 1) {
        store.transaction(() => {
          store.set({ count: 2 });
          store.set({ count: 3 });
        });
      }
    });

    store.set({ count: 1 });

    expect(changes).toEqual([
      [0, 1],
      [1, 3],
    ]);
  });

  test("queues reentrant writes for a later notification", () => {
    const store = createStore({ count: 0 });
    const changes: Array<[number, number]> = [];

    store.subscribe((next, previous) => {
      changes.push([previous.count, next.count]);
      if (next.count === 1) {
        store.set({ count: 2 });
      }
    });

    store.set({ count: 1 });

    expect(changes).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  test("keeps notification state valid after a listener throws", () => {
    const store = createStore({ count: 0 });
    let calls = 0;
    const subscription = store.subscribe(() => {
      calls += 1;
      throw new Error("listener failed");
    });

    expect(() => store.set({ count: 1 })).toThrow("listener failed");
    subscription.dispose();
    expect(() => store.set({ count: 2 })).not.toThrow();
    expect(calls).toBe(1);
  });

  test("disposes subscriptions and rejects new writes", () => {
    const store = createStore({ count: 0 }, { name: "counter" });
    const subscription = store.subscribe(() => {});
    store.dispose();
    store.dispose();
    subscription.dispose();
    subscription.dispose();

    expect(store.get()).toEqual({ count: 0 });
    expect(store.select((state) => state.count)).toBe(0);
    expect(() => store.set({ count: 1 })).toThrow(StoreDisposedError);
    expect(() => store.update(() => {})).toThrow(StoreDisposedError);
    expect(() => store.transaction(() => {})).toThrow(StoreDisposedError);
    expect(() => store.subscribe(() => {})).toThrow('Store "counter" has been disposed');
    expect(() => store.subscribeNotify(() => {})).toThrow(StoreDisposedError);
    expect(() =>
      store.subscribeSelector(
        (state) => state.count,
        () => {},
      ),
    ).toThrow(StoreDisposedError);
  });

  test("stops notifying when a listener disposes the store", () => {
    const store = createStore({ count: 0 });
    const calls: string[] = [];

    store.subscribe(() => {
      calls.push("first");
      store.dispose();
    });
    store.subscribe(() => {
      calls.push("second");
    });
    store.subscribeNotify(() => {
      calls.push("notify");
    });

    store.set({ count: 1 });

    expect(calls).toEqual(["first"]);
    expect(store.get()).toEqual({ count: 1 });
  });

  test("cleans up a store disposed inside a transaction", () => {
    const store = createStore({ count: 0 });
    let notifications = 0;
    store.subscribeNotify(() => {
      notifications += 1;
    });

    store.transaction(() => {
      store.set({ count: 1 });
      store.dispose();
    });

    expect(store.get()).toEqual({ count: 1 });
    expect(notifications).toBe(0);
  });
});
