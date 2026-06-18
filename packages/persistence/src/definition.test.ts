import { describe, expect, test } from "bun:test";

import { deserializePersistedRecord } from "./definition";
import {
  createPersistenceDefinition,
  PersistenceMigrationError,
  PersistenceValidationError,
  PersistenceVersionError,
} from "./index";

describe("persistence definitions", () => {
  test("supports identity and different persisted shapes", async () => {
    const identity = createPersistenceDefinition<{ count: number }>({
      key: "identity",
      version: 1,
      serialize: (state) => state,
      deserialize: (value) => value,
    });
    expect(identity.serialize({ count: 1 })).toEqual({ count: 1 });

    const partial = createPersistenceDefinition<
      { selectedIds: readonly string[]; cache: Map<string, object> },
      { selectedIds: readonly string[] }
    >({
      key: "partial",
      version: 1,
      serialize: (state) => ({ selectedIds: state.selectedIds }),
      deserialize: (value) => ({
        selectedIds: value.selectedIds,
        cache: new Map(),
      }),
    });

    const persisted = partial.serialize({
      selectedIds: ["one"],
      cache: new Map([["ignored", {}]]),
    });
    expect(persisted).toEqual({ selectedIds: ["one"] });
    expect(
      await deserializePersistedRecord(partial, {
        version: 1,
        value: persisted,
      }),
    ).toEqual({
      selectedIds: ["one"],
      cache: new Map(),
    });
  });

  test("runs ordered migrations and validates the current shape", async () => {
    const validationInputs: unknown[] = [];
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "counter",
      version: 3,
      migrations: {
        1: (value) => ({ count: Number(value) }),
        2: (value) => ({ count: (value as { count: number }).count + 1 }),
      },
      validate(value) {
        validationInputs.push(value);
        const count = (value as { count?: unknown }).count;
        if (typeof count !== "number") throw new Error("invalid count");
        return { count };
      },
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    const state = await deserializePersistedRecord(definition, {
      version: 1,
      value: "2",
    });

    expect(state).toEqual({ count: 3 });
    expect(validationInputs).toEqual([{ count: 3 }]);
  });

  test("supports a direct migration function", async () => {
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "counter",
      version: 2,
      migrate: (value, fromVersion, toVersion) => ({
        count: Number(value) + fromVersion + toVersion,
      }),
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    expect(
      await deserializePersistedRecord(definition, {
        version: 0,
        value: 1,
      }),
    ).toEqual({ count: 3 });
  });

  test("reports missing migrations with version context", async () => {
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "counter",
      version: 3,
      migrations: {
        1: () => ({ count: 1 }),
      },
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    const error = await deserializePersistedRecord(definition, {
      version: 1,
      value: {},
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PersistenceMigrationError);
    expect(error).toMatchObject({
      key: "counter",
      fromVersion: 1,
      toVersion: 3,
    });
  });

  test("rejects future versions", async () => {
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "counter",
      version: 1,
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    const error = await deserializePersistedRecord(definition, {
      version: 2,
      value: { count: 1 },
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PersistenceVersionError);
    expect(error).toMatchObject({
      key: "counter",
      storedVersion: 2,
      supportedVersion: 1,
    });
  });

  test("wraps migration and validation failures", async () => {
    const migrationFailure = new Error("migration failed");
    const migrating = createPersistenceDefinition<{ count: number }>({
      key: "migrating",
      version: 2,
      migrations: {
        1: () => {
          throw migrationFailure;
        },
      },
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    const migrationError = await deserializePersistedRecord(migrating, {
      version: 1,
      value: {},
    }).catch((caught: unknown) => caught);
    expect(migrationError).toBeInstanceOf(PersistenceMigrationError);
    if (!(migrationError instanceof PersistenceMigrationError)) {
      throw new Error("Expected PersistenceMigrationError");
    }
    expect(migrationError.cause).toBe(migrationFailure);

    const validationFailure = new Error("validation failed");
    const validating = createPersistenceDefinition<{ count: number }>({
      key: "validating",
      version: 1,
      validate: () => {
        throw validationFailure;
      },
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    const validationError = await deserializePersistedRecord(validating, {
      version: 1,
      value: {},
    }).catch((caught: unknown) => caught);
    expect(validationError).toBeInstanceOf(PersistenceValidationError);
    if (!(validationError instanceof PersistenceValidationError)) {
      throw new Error("Expected PersistenceValidationError");
    }
    expect(validationError.cause).toBe(validationFailure);
  });

  test("creates immutable definitions", () => {
    const definition = createPersistenceDefinition<{ count: number }>({
      key: "counter",
      version: 1,
      migrations: {},
      serialize: (state) => state,
      deserialize: (value) => value,
    });

    expect(Object.isFrozen(definition)).toBe(true);
    expect(Object.isFrozen(definition.migrations)).toBe(true);
  });
});
