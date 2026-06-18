import type { PersistedRecord } from "./contracts";

/**
 * Indicates that an optimistic persistence write used a stale revision.
 */
export class PersistenceConflictError extends Error {
  /** Key whose write conflicted. */
  readonly key: string;

  /** Revision supplied by the caller, when present. */
  readonly expectedRevision?: string;

  /** Revision currently stored by the backend, when available. */
  readonly actualRevision?: string;

  /** Current backend record, when the adapter can provide it safely. */
  readonly current?: PersistedRecord;

  /**
   * @param options - Conflict key, revisions, and optional current record.
   */
  constructor(options: {
    key: string;
    expectedRevision?: string;
    actualRevision?: string;
    current?: PersistedRecord;
  }) {
    super(`Persistence revision conflict for key "${options.key}"`);
    this.name = "PersistenceConflictError";
    this.key = options.key;
    this.expectedRevision = options.expectedRevision;
    this.actualRevision = options.actualRevision;
    this.current = options.current;
  }
}

/**
 * Indicates that persisted data was written by a newer unsupported schema.
 */
export class PersistenceVersionError extends Error {
  /** Key containing the unsupported record. */
  readonly key: string;

  /** Version found in the stored record. */
  readonly storedVersion: number;

  /** Latest version supported by the active definition. */
  readonly supportedVersion: number;

  /**
   * @param options - Key and stored/supported version details.
   */
  constructor(options: { key: string; storedVersion: number; supportedVersion: number }) {
    super(
      `Persisted version ${options.storedVersion} for key "${options.key}" is newer than supported version ${options.supportedVersion}`,
    );
    this.name = "PersistenceVersionError";
    this.key = options.key;
    this.storedVersion = options.storedVersion;
    this.supportedVersion = options.supportedVersion;
  }
}

/**
 * Wraps a failure while migrating historical persisted data.
 */
export class PersistenceMigrationError extends Error {
  /** Key whose value could not be migrated. */
  readonly key: string;

  /** Original stored version. */
  readonly fromVersion: number;

  /** Target definition version. */
  readonly toVersion: number;

  /** Original migration error. */
  override readonly cause: unknown;

  /**
   * @param options - Key, migration range, and original failure.
   */
  constructor(options: { key: string; fromVersion: number; toVersion: number; cause: unknown }) {
    super(
      `Failed to migrate key "${options.key}" from version ${options.fromVersion} to ${options.toVersion}`,
      { cause: options.cause },
    );
    this.name = "PersistenceMigrationError";
    this.key = options.key;
    this.fromVersion = options.fromVersion;
    this.toVersion = options.toVersion;
    this.cause = options.cause;
  }
}

/**
 * Wraps a failure while validating the current persisted shape.
 */
export class PersistenceValidationError extends Error {
  /** Key whose value failed validation. */
  readonly key: string;

  /** Original validation error. */
  override readonly cause: unknown;

  /**
   * @param options - Key and original validation failure.
   */
  constructor(options: { key: string; cause: unknown }) {
    super(`Failed to validate persisted value for key "${options.key}"`, {
      cause: options.cause,
    });
    this.name = "PersistenceValidationError";
    this.key = options.key;
    this.cause = options.cause;
  }
}
