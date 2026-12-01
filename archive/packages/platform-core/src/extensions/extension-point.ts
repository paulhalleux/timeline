/** @internal */
export const extensionPointMetadata: unique symbol = Symbol("extensionPointMetadata");

/** Policy used when multiple contributions resolve to the same key. */
export type ExtensionDuplicatePolicy = "allow" | "error" | "replace";

/**
 * Configures a typed extension-point token.
 *
 * @typeParam TValue - Value accepted by the extension point.
 */
export interface ExtensionPointOptions<TValue> {
  /** Stable identifier used in diagnostics. */
  readonly id: string;
  /** Optional stable key used for duplicate handling. */
  readonly key?: (value: TValue) => string;
  /**
   * Duplicate-key behavior.
   *
   * @defaultValue `"error"` when `key` is configured, otherwise `"allow"`.
   */
  readonly duplicates?: ExtensionDuplicatePolicy;
  /** Optional numeric ordering selector applied before insertion order. */
  readonly order?: (value: TValue) => number;
  /** Optional normalization or validation callback. */
  readonly validate?: (value: TValue) => TValue;
}

/** Internal immutable metadata carried by an extension-point token. */
export interface ExtensionPointMetadata<TValue> {
  readonly key?: (value: TValue) => string;
  readonly duplicates: ExtensionDuplicatePolicy;
  readonly order?: (value: TValue) => number;
  readonly validate?: (value: TValue) => TValue;
}

/**
 * Immutable typed token representing an extension contract.
 *
 * Contributions are stored per platform instance and never on this token.
 *
 * @typeParam TValue - Value accepted by the extension point.
 */
export interface ExtensionPoint<TValue> {
  /** Stable identifier used in diagnostics. */
  readonly id: string;
  /** Phantom value type carried by the token. */
  readonly __value?: TValue;
  /** @internal Static resolution metadata. */
  readonly [extensionPointMetadata]: ExtensionPointMetadata<TValue>;
}

/** Extracts the contribution value represented by an extension-point token. */
export type ExtensionValue<TPoint> = TPoint extends ExtensionPoint<infer TValue> ? TValue : never;

/**
 * Creates an immutable typed extension-point token.
 *
 * @typeParam TValue - Value accepted by the extension point.
 * @param options - Identifier, duplicate, ordering, and validation options.
 * @returns A frozen static extension-point definition.
 */
export const createExtensionPoint = <TValue>(
  options: ExtensionPointOptions<TValue>,
): ExtensionPoint<TValue> => {
  if (options.id.length === 0) {
    throw new TypeError("Extension point id must not be empty");
  }
  if (options.duplicates !== undefined && options.key === undefined) {
    throw new TypeError("Extension point duplicate policies require a key selector");
  }

  const metadata: ExtensionPointMetadata<TValue> = Object.freeze({
    key: options.key,
    duplicates: options.duplicates ?? (options.key === undefined ? "allow" : "error"),
    order: options.order,
    validate: options.validate,
  });

  return Object.freeze({
    id: options.id,
    [extensionPointMetadata]: metadata,
  });
};

/**
 * Checks whether a runtime value is an extension-point token.
 *
 * @param value - Value to inspect.
 * @returns Whether the value carries extension-point metadata.
 * @internal
 */
export const isExtensionPoint = (value: unknown): value is ExtensionPoint<unknown> =>
  typeof value === "object" && value !== null && extensionPointMetadata in value;
