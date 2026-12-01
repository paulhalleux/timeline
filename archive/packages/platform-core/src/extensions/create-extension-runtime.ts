import { createStore, type Disposable, type ReadonlyStore, type WritableStore } from "@ptl/store";

import type { ContributionOwner } from "../ownership/contribution-owner";
import {
  DerivedContributionError,
  DuplicateDerivedContributionKeyError,
  DuplicateExtensionContributionError,
  DuplicateExtensionPointIdError,
  UnknownExtensionPointError,
} from "./extension-errors";
import { extensionPointMetadata, isExtensionPoint, type ExtensionPoint } from "./extension-point";
import type {
  DerivedContribution,
  DerivedContributionOptions,
  ExtensionContribution,
  ExtensionService,
  ExtensionStoreSource,
  OwnedExtensionService,
} from "./extension-types";

interface ContributionRecord<TValue> {
  readonly ownerId: string;
  readonly insertionOrder: number;
  key?: string;
  value: TValue;
  disposed: boolean;
}

interface PreparedContribution<TValue> {
  readonly key?: string;
  readonly value: TValue;
}

interface InternalContribution<TValue> {
  readonly contribution: ContributionRecord<TValue>;
}

interface ExtensionPointRecord<TValue> {
  readonly point: ExtensionPoint<TValue>;
  readonly ownerId: string;
  readonly contributions: ContributionRecord<TValue>[];
  readonly store: WritableStore<readonly TValue[]>;
}

interface ExtensionRuntime {
  readonly service: ExtensionService;
  createOwnedService(ownerId: string, owner: ContributionOwner): OwnedExtensionService;
  registerExposedPoints(ownerId: string, owner: ContributionOwner, exposed: unknown): void;
}

/**
 * Compares resolved extension snapshots by value identity and position.
 *
 * @param left - Previous resolved snapshot.
 * @param right - Next resolved snapshot.
 * @returns Whether both snapshots expose the same values in the same order.
 */
const equalSnapshots = (left: readonly unknown[], right: readonly unknown[]): boolean =>
  left.length === right.length && left.every((value, index) => Object.is(value, right[index]));

/**
 * Creates the per-platform extension registry and setup-scoped façades.
 *
 * @returns Public observation and internal ownership capabilities.
 * @internal
 */
export const createExtensionRuntime = (): ExtensionRuntime => {
  const records = new Map<object, ExtensionPointRecord<unknown>>();
  const recordsById = new Map<string, ExtensionPointRecord<unknown>>();
  const dirtyRecords = new Set<ExtensionPointRecord<unknown>>();
  let insertionOrder = 0;
  let transactionDepth = 0;
  const internalContributions = new WeakMap<object, unknown>();

  const requireRecord = <TValue>(point: ExtensionPoint<TValue>): ExtensionPointRecord<TValue> => {
    const record = records.get(point);
    if (!record) throw new UnknownExtensionPointError(point.id);
    return record as ExtensionPointRecord<TValue>;
  };

  const resolve = <TValue>(record: ExtensionPointRecord<TValue>): readonly TValue[] => {
    const metadata = record.point[extensionPointMetadata];
    const active = record.contributions.filter((contribution) => !contribution.disposed);
    let visible = active;

    if (metadata.duplicates === "replace" && metadata.key) {
      const latestByKey = new Map<string, ContributionRecord<TValue>>();
      const unkeyed: ContributionRecord<TValue>[] = [];
      for (const contribution of active) {
        if (contribution.key === undefined) {
          unkeyed.push(contribution);
        } else {
          latestByKey.set(contribution.key, contribution);
        }
      }
      visible = [...unkeyed, ...latestByKey.values()];
    }

    visible.sort((left, right) => {
      if (metadata.order) {
        const orderDifference = metadata.order(left.value) - metadata.order(right.value);
        if (orderDifference !== 0) return orderDifference;
      }
      return left.insertionOrder - right.insertionOrder;
    });

    return Object.freeze(visible.map((contribution) => contribution.value));
  };

  const flushRecord = (record: ExtensionPointRecord<unknown>): void => {
    record.store.set(resolve(record));
  };

  const markDirty = (record: ExtensionPointRecord<unknown>): void => {
    if (transactionDepth > 0) {
      dirtyRecords.add(record);
      return;
    }
    flushRecord(record);
  };

  const transaction = <TResult>(callback: () => TResult): TResult => {
    transactionDepth += 1;
    try {
      return callback();
    } finally {
      transactionDepth -= 1;
      if (transactionDepth === 0) {
        const recordsToFlush = [...dirtyRecords];
        dirtyRecords.clear();
        for (const record of recordsToFlush) flushRecord(record);
      }
    }
  };

  const removeContribution = <TValue>(
    record: ExtensionPointRecord<TValue>,
    contribution: ContributionRecord<TValue>,
  ): void => {
    if (contribution.disposed) return;
    contribution.disposed = true;
    markDirty(record as ExtensionPointRecord<unknown>);
  };

  const prepareContribution = <TValue>(
    point: ExtensionPoint<TValue>,
    input: TValue,
  ): PreparedContribution<TValue> => {
    const metadata = point[extensionPointMetadata];
    const value = metadata.validate ? metadata.validate(input) : input;
    return {
      key: metadata.key?.(value),
      value,
    };
  };

  const assertNoDuplicateContributions = <TValue>(
    ownerId: string,
    record: ExtensionPointRecord<TValue>,
    removals: ReadonlySet<ContributionRecord<TValue>>,
    updates: ReadonlyMap<ContributionRecord<TValue>, PreparedContribution<TValue>>,
    additions: readonly PreparedContribution<TValue>[],
  ): void => {
    const metadata = record.point[extensionPointMetadata];
    if (metadata.duplicates !== "error" || !metadata.key) return;

    const ownersByKey = new Map<string, string>();
    for (const contribution of record.contributions) {
      if (contribution.disposed || removals.has(contribution)) continue;
      const key = updates.get(contribution)?.key ?? contribution.key;
      if (key === undefined) continue;
      const existingOwner = ownersByKey.get(key);
      if (existingOwner) {
        throw new DuplicateExtensionContributionError(
          record.point.id,
          key,
          existingOwner,
          contribution.ownerId,
        );
      }
      ownersByKey.set(key, contribution.ownerId);
    }

    for (const addition of additions) {
      if (addition.key === undefined) continue;
      const existingOwner = ownersByKey.get(addition.key);
      if (existingOwner) {
        throw new DuplicateExtensionContributionError(
          record.point.id,
          addition.key,
          existingOwner,
          ownerId,
        );
      }
      ownersByKey.set(addition.key, ownerId);
    }
  };

  const addPreparedContribution = <TValue>(
    ownerId: string,
    record: ExtensionPointRecord<TValue>,
    prepared: PreparedContribution<TValue>,
  ): ExtensionContribution<TValue> => {
    const contribution: ContributionRecord<TValue> = {
      ownerId,
      insertionOrder: insertionOrder++,
      key: prepared.key,
      value: prepared.value,
      disposed: false,
    };
    record.contributions.push(contribution);
    markDirty(record as ExtensionPointRecord<unknown>);

    const handle: ExtensionContribution<TValue> = {
      point: record.point,
      get value() {
        return contribution.value;
      },
      dispose() {
        removeContribution(record, contribution);
      },
    };
    internalContributions.set(handle, {
      contribution,
    });
    return handle;
  };

  const contribute = <TValue>(
    ownerId: string,
    point: ExtensionPoint<TValue>,
    input: TValue,
  ): ExtensionContribution<TValue> => {
    const record = requireRecord(point);
    const prepared = prepareContribution(point, input);
    assertNoDuplicateContributions(ownerId, record, new Set(), new Map(), [prepared]);
    return addPreparedContribution(ownerId, record, prepared);
  };

  const unregisterPoint = (point: ExtensionPoint<unknown>): void => {
    const record = records.get(point);
    if (!record) return;

    transaction(() => {
      for (const contribution of record.contributions) {
        contribution.disposed = true;
      }
      record.contributions.length = 0;
      records.delete(point);
      recordsById.delete(point.id);
      dirtyRecords.delete(record);
      record.store.dispose();
    });
  };

  const registerPoint = (
    ownerId: string,
    owner: ContributionOwner,
    point: ExtensionPoint<unknown>,
  ): void => {
    if (records.has(point)) return;
    const existing = recordsById.get(point.id);
    if (existing) {
      throw new DuplicateExtensionPointIdError(point.id, existing.ownerId, ownerId);
    }

    const record: ExtensionPointRecord<unknown> = {
      point,
      ownerId,
      contributions: [],
      store: createStore<readonly unknown[]>(Object.freeze([]), {
        equality: equalSnapshots,
        name: `extension:${point.id}`,
      }),
    };
    records.set(point, record);
    recordsById.set(point.id, record);
    owner.add(() => unregisterPoint(point));
  };

  const registerExposedPoints = (
    ownerId: string,
    owner: ContributionOwner,
    exposed: unknown,
  ): void => {
    const visited = new WeakSet<object>();

    const visit = (value: unknown): void => {
      if (typeof value !== "object" || value === null) return;
      if (visited.has(value)) return;
      visited.add(value);

      if (isExtensionPoint(value)) {
        registerPoint(ownerId, owner, value);
        return;
      }

      for (const nested of Object.values(value)) visit(nested);
    };

    visit(exposed);
  };

  const getInternalContribution = <TValue>(
    contribution: ExtensionContribution<TValue>,
  ): InternalContribution<TValue> => {
    const internal = internalContributions.get(contribution);
    if (!internal) {
      throw new TypeError("Unknown extension contribution handle");
    }
    return internal as InternalContribution<TValue>;
  };

  const createDerivedContribution = <TSource, TTarget, TState = readonly TSource[]>(
    ownerId: string,
    owner: ContributionOwner,
    options: DerivedContributionOptions<TSource, TTarget, TState>,
  ): DerivedContribution => {
    if (options.id.length === 0) {
      throw new TypeError("Derived contribution id must not be empty");
    }

    const targetRecord = requireRecord(options.target);
    const errorStore = createStore<unknown | undefined>(undefined, {
      name: `derived-extension:${options.id}`,
    });
    let sourceId = "store";
    let readSource: () => readonly TSource[];
    let subscribeSource: (listener: () => void) => Disposable;

    if (isExtensionPoint(options.source)) {
      const sourcePoint = options.source as ExtensionPoint<TSource>;
      const sourceRecord = requireRecord(sourcePoint);
      const sourceStore = sourceRecord.store.readonly();
      sourceId = sourcePoint.id;
      readSource = () => sourceStore.get();
      subscribeSource = (listener) => sourceStore.subscribeNotify(listener);
    } else if (
      typeof options.source === "object" &&
      options.source !== null &&
      "store" in options.source
    ) {
      const source = options.source as ExtensionStoreSource<TState, TSource>;
      sourceId = source.id ?? "store";
      readSource = () => source.select(source.store.get());
      subscribeSource = (listener) => source.store.subscribeNotify(listener);
    } else {
      const sourceStore = options.source as ReadonlyStore<readonly TSource[]>;
      readSource = () => sourceStore.get();
      subscribeSource = (listener) => sourceStore.subscribeNotify(listener);
    }

    let disposed = false;
    let current = new Map<string, ExtensionContribution<TTarget>>();
    let unkeyed: ExtensionContribution<TTarget>[] = [];

    const reconcile = (nextValues: readonly TTarget[]): void => {
      const preparedValues = nextValues.map((value) => prepareContribution(options.target, value));

      if (!options.key) {
        const removals = new Set(
          unkeyed.map((contribution) => getInternalContribution(contribution).contribution),
        );
        assertNoDuplicateContributions(ownerId, targetRecord, removals, new Map(), preparedValues);

        transaction(() => {
          for (const contribution of unkeyed) contribution.dispose();
          unkeyed = preparedValues.map((prepared) =>
            addPreparedContribution(ownerId, targetRecord, prepared),
          );
        });
        return;
      }

      const nextByKey = new Map<string, PreparedContribution<TTarget>>();
      for (const [index, value] of nextValues.entries()) {
        const key = options.key(value);
        if (nextByKey.has(key)) {
          throw new DuplicateDerivedContributionKeyError(options.id, key);
        }
        nextByKey.set(key, preparedValues[index]!);
      }

      const removals = new Set<ContributionRecord<TTarget>>();
      const updates = new Map<ContributionRecord<TTarget>, PreparedContribution<TTarget>>();
      const additions: PreparedContribution<TTarget>[] = [];

      for (const [key, contribution] of current) {
        const prepared = nextByKey.get(key);
        const internal = getInternalContribution(contribution);
        if (!prepared) {
          removals.add(internal.contribution);
        } else if (!Object.is(internal.contribution.value, prepared.value)) {
          updates.set(internal.contribution, prepared);
        }
      }
      for (const [key, prepared] of nextByKey) {
        if (!current.has(key)) additions.push(prepared);
      }

      assertNoDuplicateContributions(ownerId, targetRecord, removals, updates, additions);

      transaction(() => {
        const next = new Map<string, ExtensionContribution<TTarget>>();

        for (const [key, prepared] of nextByKey) {
          const existing = current.get(key);
          if (existing) {
            const internal = getInternalContribution(existing);
            if (updates.has(internal.contribution)) {
              internal.contribution.key = prepared.key;
              internal.contribution.value = prepared.value;
              markDirty(targetRecord as ExtensionPointRecord<unknown>);
            }
            next.set(key, existing);
          } else {
            next.set(key, addPreparedContribution(ownerId, targetRecord, prepared));
          }
        }

        for (const [key, contribution] of current) {
          if (!nextByKey.has(key)) contribution.dispose();
        }
        current = next;
      });
    };

    const recalculate = (): void => {
      if (disposed) return;
      try {
        const nextValues = options.derive(readSource());
        reconcile(nextValues);
        errorStore.set(undefined);
      } catch (error) {
        errorStore.set(new DerivedContributionError(options.id, sourceId, error));
      }
    };

    recalculate();
    const sourceSubscription = subscribeSource(recalculate);

    const handle: DerivedContribution = {
      id: options.id,
      error: errorStore.readonly(),
      dispose() {
        if (disposed) return;
        disposed = true;
        sourceSubscription.dispose();
        transaction(() => {
          for (const contribution of current.values()) {
            contribution.dispose();
          }
          current.clear();
          for (const contribution of unkeyed) contribution.dispose();
          unkeyed = [];
        });
        errorStore.dispose();
      },
    };
    owner.add(handle);
    return handle;
  };

  const service: ExtensionService = Object.freeze({
    getAll<TValue>(point: ExtensionPoint<TValue>): readonly TValue[] {
      return requireRecord(point).store.get();
    },

    select<TValue>(point: ExtensionPoint<TValue>): ReadonlyStore<readonly TValue[]> {
      return requireRecord(point).store.readonly();
    },
  });

  return {
    service,

    createOwnedService(ownerId: string, owner: ContributionOwner): OwnedExtensionService {
      const contributions = new Set<ExtensionContribution<unknown>>();

      owner.add(() => {
        transaction(() => {
          for (const contribution of contributions) {
            contribution.dispose();
          }
          contributions.clear();
        });
      });

      return Object.freeze({
        getAll: service.getAll,
        select: service.select,

        register<TValue>(point: ExtensionPoint<TValue>): ExtensionPoint<TValue> {
          registerPoint(ownerId, owner, point as ExtensionPoint<unknown>);
          return point;
        },

        contribute<TValue>(
          point: ExtensionPoint<TValue>,
          value: TValue,
        ): ExtensionContribution<TValue> {
          const contribution = contribute(ownerId, point, value);
          contributions.add(contribution as ExtensionContribution<unknown>);
          return contribution;
        },

        derive<TSource, TTarget, TState = readonly TSource[]>(
          options: DerivedContributionOptions<TSource, TTarget, TState>,
        ): DerivedContribution {
          return createDerivedContribution(ownerId, owner, options);
        },
      });
    },

    registerExposedPoints,
  };
};
