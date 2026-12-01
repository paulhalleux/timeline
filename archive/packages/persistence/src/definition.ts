import type { PersistedRecord } from "./contracts";
import {
  PersistenceMigrationError,
  PersistenceValidationError,
  PersistenceVersionError,
} from "./errors";

/**
 * Transforms one historical persisted value into the next version's shape.
 *
 * Migration values are intentionally `unknown`; each migration is responsible
 * for validating or narrowing the historical shape it accepts.
 */
export type PersistenceMigration = (value: unknown) => unknown | Promise<unknown>;

/**
 * Defines serialization, deserialization, validation, and migration policy for
 * one persisted store value.
 *
 * The runtime state and persisted shape may differ, allowing transient or
 * non-serializable runtime fields to be reconstructed during deserialization.
 *
 * Exactly one migration strategy may be supplied: {@link PersistenceDefinition.migrate}
 * for a direct migration to the current version, or
 * {@link PersistenceDefinition.migrations} for ordered one-version steps.
 *
 * @typeParam TState - Live runtime state type.
 * @typeParam TPersisted - Data-only persisted representation.
 */
export interface PersistenceDefinition<TState, TPersisted = TState> {
  /** Opaque adapter key for this persisted value. */
  readonly key: string;

  /** Current non-negative schema version. */
  readonly version: number;

  /**
   * Ordered migration steps keyed by their source version.
   *
   * Entry `1` migrates version 1 to version 2, entry `2` migrates version 2 to
   * version 3, and so on.
   */
  readonly migrations?: Readonly<Record<number, PersistenceMigration>>;

  /**
   * Converts live state into its persisted representation.
   *
   * @param state - Current live state snapshot.
   * @returns The data-only persisted value.
   */
  serialize(state: TState): TPersisted;

  /**
   * Reconstructs live state from the validated current persisted shape.
   *
   * @param value - Current persisted value after migration and validation.
   * @returns A live state snapshot.
   */
  deserialize(value: TPersisted): TState;

  /**
   * Directly migrates any supported historical value to the current shape.
   *
   * Cannot be combined with {@link PersistenceDefinition.migrations}.
   *
   * @param value - Historical persisted value.
   * @param fromVersion - Stored schema version.
   * @param toVersion - Current definition version.
   * @returns The current persisted shape.
   */
  migrate?(
    value: unknown,
    fromVersion: number,
    toVersion: number,
  ): TPersisted | Promise<TPersisted>;

  /**
   * Validates and narrows a migrated value to the current persisted shape.
   *
   * Validation runs after all required migrations and before deserialization.
   *
   * @param value - Current-version migrated value.
   * @returns The validated persisted value.
   */
  validate?(value: unknown): TPersisted | Promise<TPersisted>;
}

/**
 * Validates and freezes a persistence definition.
 *
 * @typeParam TState - Live runtime state type.
 * @typeParam TPersisted - Persisted representation type.
 * @param definition - Definition to validate.
 * @returns An immutable definition with an immutable migration map.
 * @throws {@link TypeError} For an empty key, invalid version, or conflicting
 * migration strategies.
 */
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

/**
 * Migrates, validates, and deserializes a persisted record into live state.
 *
 * This helper implements the definition-side hydration pipeline. It does not
 * read from an adapter or mutate a store.
 *
 * @typeParam TState - Live runtime state type.
 * @typeParam TPersisted - Persisted representation type.
 * @param definition - Persistence definition controlling the conversion.
 * @param record - Versioned record read from an adapter.
 * @returns The reconstructed live state.
 * @throws {@link PersistenceVersionError} When the stored version is newer than supported.
 * @throws {@link PersistenceMigrationError} When migration fails or a step is missing.
 * @throws {@link PersistenceValidationError} When current-shape validation fails.
 * @throws Any error raised by `deserialize`.
 */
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
