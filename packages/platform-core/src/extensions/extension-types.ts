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
export interface OwnedExtensionService {
  /**
   * Adds an owned value to a registered extension point.
   *
   * The returned handle may be disposed early. Remaining contributions owned by
   * the plugin are removed together when its ownership scope is disposed.
   */
  contribute<TValue>(point: ExtensionPoint<TValue>, value: TValue): ExtensionContribution<TValue>;
}
