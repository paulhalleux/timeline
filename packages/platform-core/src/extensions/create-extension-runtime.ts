import { createStore, type ReadonlyStore, type WritableStore } from "@ptl/store";

import type { ContributionOwner } from "../ownership/contribution-owner";
import {
  DuplicateExtensionContributionError,
  DuplicateExtensionPointIdError,
  UnknownExtensionPointError,
} from "./extension-errors";
import { extensionPointMetadata, isExtensionPoint, type ExtensionPoint } from "./extension-point";
import type {
  ExtensionContribution,
  ExtensionService,
  OwnedExtensionService,
} from "./extension-types";

interface ContributionRecord<TValue> {
  readonly ownerId: string;
  readonly insertionOrder: number;
  readonly key?: string;
  readonly value: TValue;
  disposed: boolean;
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

  const contribute = <TValue>(
    ownerId: string,
    point: ExtensionPoint<TValue>,
    input: TValue,
  ): ExtensionContribution<TValue> => {
    const record = requireRecord(point);
    const metadata = point[extensionPointMetadata];
    const value = metadata.validate ? metadata.validate(input) : input;
    const key = metadata.key?.(value);

    if (metadata.duplicates === "error" && key !== undefined) {
      const existing = record.contributions.find(
        (contribution) => !contribution.disposed && contribution.key === key,
      );
      if (existing) {
        throw new DuplicateExtensionContributionError(point.id, key, existing.ownerId, ownerId);
      }
    }

    const contribution: ContributionRecord<TValue> = {
      ownerId,
      insertionOrder: insertionOrder++,
      key,
      value,
      disposed: false,
    };
    record.contributions.push(contribution);
    markDirty(record as ExtensionPointRecord<unknown>);

    return {
      point,
      value,
      dispose() {
        removeContribution(record, contribution);
      },
    };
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
        contribute<TValue>(
          point: ExtensionPoint<TValue>,
          value: TValue,
        ): ExtensionContribution<TValue> {
          const contribution = contribute(ownerId, point, value);
          contributions.add(contribution as ExtensionContribution<unknown>);
          return contribution;
        },
      });
    },

    registerExposedPoints,
  };
};
