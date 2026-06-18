/** @internal */
export const contextKeyMarker: unique symbol = Symbol("contextKeyMarker");

/**
 * Immutable typed token representing one flattened platform context fact.
 *
 * @typeParam TValue - Value stored under the key.
 */
export interface ContextKey<TValue> {
  /** Stable identifier used for ownership and diagnostics. */
  readonly id: string;
  /** Value used before assignment and after definition disposal. */
  readonly defaultValue: TValue;
  /** Phantom value type carried by the token. */
  readonly __value?: TValue;
  /** @internal Runtime token marker. */
  readonly [contextKeyMarker]: true;
}

/**
 * Creates an immutable typed context-key token.
 *
 * @typeParam TValue - Value stored under the key.
 * @param options - Stable identifier and default value.
 * @returns A frozen static context-key definition.
 */
export const createContextKey = <TValue>(options: {
  readonly id: string;
  readonly defaultValue: TValue;
}): ContextKey<TValue> => {
  if (options.id.length === 0) {
    throw new TypeError("Context key id must not be empty");
  }
  return Object.freeze({
    id: options.id,
    defaultValue: options.defaultValue,
    [contextKeyMarker]: true as const,
  });
};

/**
 * Checks whether a runtime value is a context-key token.
 *
 * @param value - Value to inspect.
 * @returns Whether the value carries context-key metadata.
 * @internal
 */
export const isContextKey = (value: unknown): value is ContextKey<unknown> =>
  typeof value === "object" && value !== null && contextKeyMarker in value;
