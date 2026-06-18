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
