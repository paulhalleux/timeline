import type { Disposable, ReadonlyStore } from "@ptl/store";

import type { ExtensionPoint } from "./extension-point";

/**
 * Owned handle for one extension contribution.
 *
 * @typeParam TValue - Contributed value type.
 */
export interface ExtensionContribution<TValue> extends Disposable {
  /** Target extension point. */
  readonly point: ExtensionPoint<TValue>;
  /** Validated value retained by the contribution. */
  readonly value: TValue;
}

/**
 * Explicit store projection used as a derived-contribution source.
 *
 * @typeParam TState - Source store state.
 * @typeParam TValue - Projected list item type.
 */
export interface ExtensionStoreSource<TState, TValue> {
  /** Observable source store. */
  readonly store: ReadonlyStore<TState>;
  /** Selects the source values used by the derivation. */
  readonly select: (state: TState) => readonly TValue[];
  /** Optional diagnostic label. @defaultValue `"store"` */
  readonly id?: string;
}

/** Source accepted by a derived extension contribution. */
export type DerivedContributionSource<TSource, TState = readonly TSource[]> =
  | ExtensionPoint<TSource>
  | ReadonlyStore<readonly TSource[]>
  | ExtensionStoreSource<TState, TSource>;

/**
 * Configures a reactive projection into an extension point.
 *
 * @typeParam TSource - Source list item type.
 * @typeParam TTarget - Target contribution value type.
 */
export interface DerivedContributionOptions<TSource, TTarget, TState = readonly TSource[]> {
  /** Stable identifier used in diagnostics. */
  readonly id: string;
  /** Extension point or explicit store projection to observe. */
  readonly source: DerivedContributionSource<TSource, TState>;
  /** Target extension point receiving derived values. */
  readonly target: ExtensionPoint<TTarget>;
  /** Computes a complete target snapshot from the current source values. */
  readonly derive: (source: readonly TSource[]) => readonly TTarget[];
  /** Optional stable reconciliation key for preserving target identity. */
  readonly key?: (target: TTarget) => string;
}

/** Owned handle for one reactive derived projection. */
export interface DerivedContribution extends Disposable {
  /** Stable derived-contribution identifier. */
  readonly id: string;
  /** Last derivation failure, cleared after the next successful update. */
  readonly error: ReadonlyStore<unknown | undefined>;
}

/** Public immutable extension observation capability. */
export interface ExtensionService {
  /**
   * Returns the current resolved values for a registered extension point.
   *
   * @throws {@link UnknownExtensionPointError} When the point is unavailable.
   */
  getAll<TValue>(point: ExtensionPoint<TValue>): readonly TValue[];

  /**
   * Returns the stable read-only store for a registered extension point.
   *
   * Every emitted array is a frozen immutable snapshot.
   *
   * @throws {@link UnknownExtensionPointError} When the point is unavailable.
   */
  select<TValue>(point: ExtensionPoint<TValue>): ReadonlyStore<readonly TValue[]>;
}

/** Setup-scoped extension capability that automatically owns contributions. */
export interface OwnedExtensionService extends ExtensionService {
  /** Registers an extension point owned by the current plugin. */
  register<TValue>(point: ExtensionPoint<TValue>): ExtensionPoint<TValue>;

  /**
   * Adds an owned value to a registered extension point.
   *
   * The returned handle may be disposed early. Remaining contributions owned by
   * the plugin are removed together when its ownership scope is disposed.
   */
  contribute<TValue>(point: ExtensionPoint<TValue>, value: TValue): ExtensionContribution<TValue>;

  /**
   * Reactively projects a source list into owned target contributions.
   *
   * Successful source changes reconcile atomically. A failed derivation keeps
   * the previous target set installed and records the failure on the returned
   * handle until a later source change succeeds.
   */
  derive<TSource, TTarget>(
    options: DerivedContributionOptions<TSource, TTarget, readonly TSource[]> & {
      readonly source: ExtensionPoint<TSource> | ReadonlyStore<readonly TSource[]>;
    },
  ): DerivedContribution;

  /** Reactively projects an explicitly selected store state. */
  derive<TState, TSource, TTarget>(
    options: DerivedContributionOptions<TSource, TTarget, TState> & {
      readonly source: ExtensionStoreSource<TState, TSource>;
    },
  ): DerivedContribution;
}
