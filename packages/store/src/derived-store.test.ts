import { describe, expect, test } from "bun:test";

import {
  createDerivedStore,
  createStore,
  createTransactionCoordinator,
  StoreDisposedError,
} from "./index";

describe("createDerivedStore", () => {
  test("derives and updates a value from one source", () => {
    const source = createStore({ first: "Paul", last: "Halleux" });
    const fullName = createDerivedStore(source, (state) => `${state.first} ${state.last}`);
    const changes: Array<[string, string]> = [];
    fullName.subscribe((next, previous) => changes.push([previous, next]));

    expect(fullName.get()).toBe("Paul Halleux");

    source.update((state) => {
      state.first = "P.";
    });

    expect(fullName.get()).toBe("P. Halleux");
    expect(changes).toEqual([["Paul Halleux", "P. Halleux"]]);
  });

  test("infers and derives values from multiple sources", () => {
    const price = createStore(10);
    const quantity = createStore(3);
    const total = createDerivedStore(
      [price, quantity] as const,
      (priceValue, quantityValue) => priceValue * quantityValue,
    );

    const result: number = total.get();
    expect(result).toBe(30);

    quantity.set(4);
    expect(total.get()).toBe(40);
  });

  test("uses custom equality and skips unchanged values", () => {
    const source = createStore({ items: [{ id: "one" }] });
    const ids = createDerivedStore(source, (state) => state.items.map((item) => item.id), {
      equality: (left, right) =>
        left.length === right.length && left.every((value, index) => value === right[index]),
    });
    let notifications = 0;
    ids.subscribeNotify(() => {
      notifications += 1;
    });

    source.set({ items: [{ id: "one" }] });
    source.set({ items: [{ id: "one" }, { id: "two" }] });

    expect(notifications).toBe(1);
  });

  test("recalculates once for a source transaction", () => {
    const source = createStore({ first: 1, second: 2 });
    let derivations = 0;
    const sum = createDerivedStore(source, (state) => {
      derivations += 1;
      return state.first + state.second;
    });

    source.transaction(() => {
      source.set({ first: 2, second: 2 });
      source.set({ first: 2, second: 3 });
    });

    expect(sum.get()).toBe(5);
    expect(derivations).toBe(2);
  });

  test("does not expose transient coordinated combinations", () => {
    const coordinator = createTransactionCoordinator();
    const price = createStore(10, { coordinator });
    const quantity = createStore(2, { coordinator });
    const total = createDerivedStore(
      [price, quantity] as const,
      (priceValue, quantityValue) => priceValue * quantityValue,
    );
    const values: number[] = [];
    total.subscribe((next) => values.push(next));

    coordinator.run(() => {
      price.set(20);
      quantity.set(3);
    });

    expect(total.get()).toBe(60);
    expect(values).toEqual([60]);
  });

  test("keeps the last value after an error and recovers", () => {
    const source = createStore(1);
    const doubled = createDerivedStore(source, (value) => {
      if (value === 2) throw new Error("derivation failed");
      return value * 2;
    });

    expect(() => source.set(2)).toThrow("derivation failed");
    expect(doubled.get()).toBe(2);

    expect(() => source.set(3)).not.toThrow();
    expect(doubled.get()).toBe(6);
  });

  test("supports nested derived stores", () => {
    const source = createStore(2);
    const doubled = createDerivedStore(source, (value) => value * 2);
    const label = createDerivedStore(doubled, (value) => `Value: ${value}`);

    source.set(3);

    expect(label.get()).toBe("Value: 6");
  });

  test("disposes source subscriptions and listeners", () => {
    const source = createStore(1);
    const doubled = createDerivedStore(source, (value) => value * 2);
    doubled.dispose();
    doubled.dispose();

    source.set(2);

    expect(doubled.get()).toBe(2);
    expect(() => doubled.subscribe(() => {})).toThrow(StoreDisposedError);
  });
});
