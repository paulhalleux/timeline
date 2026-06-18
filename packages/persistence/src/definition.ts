import type { PersistedRecord } from "./contracts";
import {
  PersistenceMigrationError,
  PersistenceValidationError,
  PersistenceVersionError,
} from "./errors";

export type PersistenceMigration = (value: unknown) => unknown | Promise<unknown>;

export interface PersistenceDefinition<TState, TPersisted = TState> {
  readonly key: string;
  readonly version: number;
  readonly migrations?: Readonly<Record<number, PersistenceMigration>>;

  serialize(state: TState): TPersisted;
  deserialize(value: TPersisted): TState;
  migrate?(
    value: unknown,
    fromVersion: number,
    toVersion: number,
  ): TPersisted | Promise<TPersisted>;
  validate?(value: unknown): TPersisted | Promise<TPersisted>;
}

export const createPersistenceDefinition = <TState, TPersisted = TState>(
  definition: PersistenceDefinition<TState, TPersisted>,
): PersistenceDefinition<TState, TPersisted> => {
  if (definition.key.length === 0) {
    throw new TypeError("Persistence definition key must not be empty");
  }
  if (!Number.isSafeInteger(definition.version) || definition.version < 0) {
    throw new TypeError("Persistence definition version must be a non-negative safe integer");
  }
  if (definition.migrate && definition.migrations) {
    throw new TypeError("Use either migrate or migrations, not both");
  }

  return Object.freeze({
    ...definition,
    migrations: definition.migrations ? Object.freeze({ ...definition.migrations }) : undefined,
  });
};

const migrateValue = async <TState, TPersisted>(
  definition: PersistenceDefinition<TState, TPersisted>,
  value: unknown,
  fromVersion: number,
): Promise<unknown> => {
  if (fromVersion === definition.version) return value;

  try {
    if (definition.migrate) {
      return await definition.migrate(value, fromVersion, definition.version);
    }

    let currentValue = value;
    for (let version = fromVersion; version < definition.version; version += 1) {
      const migration = definition.migrations?.[version];
      if (!migration) {
        throw new Error(`Missing migration from version ${version} to ${version + 1}`);
      }
      currentValue = await migration(currentValue);
    }
    return currentValue;
  } catch (error) {
    throw new PersistenceMigrationError({
      key: definition.key,
      fromVersion,
      toVersion: definition.version,
      cause: error,
    });
  }
};

export const deserializePersistedRecord = async <TState, TPersisted>(
  definition: PersistenceDefinition<TState, TPersisted>,
  record: PersistedRecord,
): Promise<TState> => {
  if (record.version > definition.version) {
    throw new PersistenceVersionError({
      key: definition.key,
      storedVersion: record.version,
      supportedVersion: definition.version,
    });
  }

  const migratedValue = await migrateValue(definition, record.value, record.version);
  let persistedValue: TPersisted;

  try {
    persistedValue = definition.validate
      ? await definition.validate(migratedValue)
      : (migratedValue as TPersisted);
  } catch (error) {
    throw new PersistenceValidationError({
      key: definition.key,
      cause: error,
    });
  }

  return definition.deserialize(persistedValue);
};
