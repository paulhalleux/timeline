import { describe, expect, test } from "bun:test";

import { createContributionOwner, OwnerDisposedError } from "./contribution-owner";

describe("ContributionOwner", () => {
  test("disposes sync and async resources in LIFO order", async () => {
    const events: string[] = [];
    const owner = createContributionOwner();

    owner.add(() => {
      events.push("first");
    });
    owner.add({
      async [Symbol.asyncDispose]() {
        await Promise.resolve();
        events.push("second");
      },
    });
    owner.add({
      dispose() {
        events.push("third");
      },
    });

    const firstDispose = owner.dispose();
    expect(owner.dispose()).toBe(firstDispose);
    await firstDispose;

    expect(owner.disposed).toBe(true);
    expect(events).toEqual(["third", "second", "first"]);
  });

  test("disposes nested owners with their parent and supports early cleanup", async () => {
    const events: string[] = [];
    const parent = createContributionOwner();
    const firstChild = parent.child("first");
    const secondChild = parent.child("second");

    firstChild.add(() => {
      events.push("first");
    });
    secondChild.add(() => {
      events.push("second");
    });

    await secondChild.dispose();
    await parent.dispose();

    expect(events).toEqual(["second", "first"]);
  });

  test("attempts every resource and aggregates cleanup failures", async () => {
    const owner = createContributionOwner();
    const events: string[] = [];
    const firstError = new Error("first");
    const secondError = new Error("second");

    owner.add(() => {
      events.push("first");
      throw firstError;
    });
    owner.add(() => {
      events.push("second");
      throw secondError;
    });

    try {
      await owner.dispose();
      throw new Error("Expected owner disposal to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(AggregateError);
      expect((error as AggregateError).errors).toEqual([secondError, firstError]);
    }
    expect(events).toEqual(["second", "first"]);
    expect(owner.disposed).toBe(true);
  });

  test("rejects registrations after disposal without consuming the resource", async () => {
    const owner = createContributionOwner();
    let disposed = false;
    const resource = {
      dispose() {
        disposed = true;
      },
    };

    await owner.dispose();

    expect(() => owner.add(resource)).toThrow(OwnerDisposedError);
    expect(disposed).toBe(false);
  });
});
