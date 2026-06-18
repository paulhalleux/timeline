import { describe, expect, test } from "bun:test";

import { PersistenceConflictError, type PersistedRecord } from "./index";

describe("persistence contracts", () => {
  test("preserves conflict context", () => {
    const current: PersistedRecord<{ count: number }> = {
      version: 1,
      value: { count: 2 },
      revision: "two",
    };

    const error = new PersistenceConflictError({
      key: "counter",
      expectedRevision: "one",
      actualRevision: "two",
      current,
    });

    expect(error.name).toBe("PersistenceConflictError");
    expect(error.key).toBe("counter");
    expect(error.expectedRevision).toBe("one");
    expect(error.actualRevision).toBe("two");
    expect(error.current).toBe(current);
  });
});
