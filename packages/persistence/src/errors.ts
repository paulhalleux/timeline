import type { PersistedRecord } from "./contracts";

export class PersistenceConflictError extends Error {
  readonly key: string;
  readonly expectedRevision?: string;
  readonly actualRevision?: string;
  readonly current?: PersistedRecord;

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

export class PersistenceVersionError extends Error {
  readonly key: string;
  readonly storedVersion: number;
  readonly supportedVersion: number;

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

export class PersistenceMigrationError extends Error {
  readonly key: string;
  readonly fromVersion: number;
  readonly toVersion: number;
  override readonly cause: unknown;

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

export class PersistenceValidationError extends Error {
  readonly key: string;
  override readonly cause: unknown;

  constructor(options: { key: string; cause: unknown }) {
    super(`Failed to validate persisted value for key "${options.key}"`, {
      cause: options.cause,
    });
    this.name = "PersistenceValidationError";
    this.key = options.key;
    this.cause = options.cause;
  }
}
