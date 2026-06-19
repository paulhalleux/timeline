/** Typed token identifying one format- or plugin-specific extension value. */
export interface SubtitleExtension<TValue> {
  readonly id: string;
  readonly __value?: TValue;
}

/** Stored extension entry with a stable string identifier. */
export interface SubtitleExtensionEntry {
  readonly id: string;
  readonly value: unknown;
}

/** Serialization-safe immutable extension collection. */
export type SubtitleExtensionMap = readonly SubtitleExtensionEntry[];

/** Creates a typed token for a format- or plugin-specific extension value. */
export const createSubtitleExtension = <TValue>(id: string): SubtitleExtension<TValue> => {
  if (id.trim().length === 0) throw new TypeError("Extension ID must not be empty");
  return Object.freeze({ id });
};

/** Creates an empty immutable extension map. */
export const emptySubtitleExtensions = (): SubtitleExtensionMap => Object.freeze([]);

/** Reads a typed value from an extension map. */
export const getSubtitleExtension = <TValue>(
  map: SubtitleExtensionMap,
  token: SubtitleExtension<TValue>,
): TValue | undefined => map.find((entry) => entry.id === token.id)?.value as TValue | undefined;

/** Returns a new extension map with a typed value added or replaced. */
export const setSubtitleExtension = <TValue>(
  map: SubtitleExtensionMap,
  token: SubtitleExtension<TValue>,
  value: TValue,
): SubtitleExtensionMap =>
  Object.freeze([
    ...map.filter((entry) => entry.id !== token.id),
    Object.freeze({ id: token.id, value }),
  ]);

/** Returns a new extension map without the supplied extension. */
export const removeSubtitleExtension = <TValue>(
  map: SubtitleExtensionMap,
  token: SubtitleExtension<TValue>,
): SubtitleExtensionMap => Object.freeze(map.filter((entry) => entry.id !== token.id));
