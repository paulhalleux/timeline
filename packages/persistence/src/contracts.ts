import type { Disposable } from "@ptl/store";

export interface PersistedRecord<TValue = unknown> {
  readonly version: number;
  readonly value: TValue;
  readonly revision?: string;
  readonly updatedAt?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface PersistenceReadOptions {
  readonly signal?: AbortSignal;
}

export interface PersistenceWriteOptions extends PersistenceReadOptions {
  readonly expectedRevision?: string;
}

export interface PersistenceAdapterCapabilities {
  readonly revisions: boolean;
  readonly subscriptions: boolean;
  readonly atomicWrite: boolean;
}

export interface PersistenceAdapter {
  readonly capabilities?: PersistenceAdapterCapabilities;

  read<TValue = unknown>(
    key: string,
    options?: PersistenceReadOptions,
  ): Promise<PersistedRecord<TValue> | undefined>;

  write<TValue = unknown>(
    key: string,
    record: PersistedRecord<TValue>,
    options?: PersistenceWriteOptions,
  ): Promise<void>;

  remove(key: string, options?: PersistenceReadOptions): Promise<void>;

  has?(key: string, options?: PersistenceReadOptions): Promise<boolean>;

  subscribe?<TValue = unknown>(
    key: string,
    listener: (record: PersistedRecord<TValue> | undefined) => void,
  ): Disposable;
}
