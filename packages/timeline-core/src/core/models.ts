import { createDerived } from "./derived.ts";

/** Options of a model. */
export interface ModelOptions<Value> {
  /**
   * @param left - The model as it was.
   * @param right - The model computed again.
   * @returns Whether they hold the same, so that the first is kept and nothing computed from it is
   * computed again. By default, only when they are one.
   */
  readonly isEqual?: (left: Value, right: Value) => boolean;
}

/**
 * A model of a timeline; see {@link defineModel}.
 *
 * @typeParam Reader - What it is computed from.
 * @typeParam Value - The model.
 */
export type Model<Reader extends object, Value> = (reader: Reader) => Value;

/**
 * Defines a model: a value derived from a timeline, computed when read and kept while everything it
 * read stays the same.
 *
 * @typeParam Reader - What it is computed from: a timeline with the state, options and members it
 * reads.
 * @typeParam Value - The model.
 * @param compute - Computes it. It must be pure. What it reads is tracked: other models, records,
 * options read one by one with `getOption`, state read by key with `getFeatureState`. It is given the
 * previous model, to keep the parts that hold the same.
 * @param options - When two models are the same.
 * @returns A function giving the model of a timeline. Each timeline has its own.
 *
 * @example
 * ```ts
 * const getLongItems = defineModel((timeline: TimelineCore) =>
 *   timeline.getItems().filter((item) => isLong(timeline.getExtent(item.id))),
 * );
 * ```
 */
export const defineModel = <Reader extends object, Value>(
  compute: (reader: Reader, previous: Value | undefined) => Value,
  { isEqual = Object.is }: ModelOptions<Value> = {},
): Model<Reader, Value> => {
  const atoms = new WeakMap<Reader, () => Value>();

  return (reader) => {
    let read = atoms.get(reader);

    if (read === undefined) {
      read = createDerived<Value>((previous) => compute(reader, previous), isEqual);
      atoms.set(reader, read);
    }

    return read();
  };
};

/**
 * Listens to a value derived from a timeline, for effects.
 *
 * @typeParam Value - The value.
 * @param timeline - The timeline.
 * @param read - Reads the value. It runs after every change: read models and slices, which are kept.
 * @param listener - Called with the value each time it changes, once the change is made.
 * @param isEqual - Tells whether two values are the same; by default, when they are one.
 * @returns A function that stops listening.
 *
 * @example
 * ```ts
 * onActivate(() => watch(timeline, () => timeline.getOption("clock"), connect));
 * ```
 */
export const watch = <Value>(
  timeline: { subscribe(listener: () => void): () => void },
  read: () => Value,
  listener: (value: Value) => void,
  isEqual: (left: Value, right: Value) => boolean = Object.is,
): (() => void) => {
  let current = read();

  return timeline.subscribe(() => {
    const next = read();
    if (isEqual(current, next)) return;

    current = next;
    listener(next);
  });
};

/**
 * Keeps the parts of a map that hold the same.
 *
 * @typeParam Key - Keys.
 * @typeParam Value - Values.
 * @param previous - The map as it was.
 * @param next - The map computed again.
 * @param isEqual - Tells whether two values hold the same.
 * @returns The map, with each value that holds the same as before being the one from before; the
 * previous map itself when all do.
 */
export const keepEntries = <Key, Value>(
  previous: ReadonlyMap<Key, Value> | undefined,
  next: ReadonlyMap<Key, Value>,
  isEqual: (left: Value, right: Value) => boolean = Object.is,
): ReadonlyMap<Key, Value> => {
  if (previous === undefined) return next;

  let same = previous.size === next.size;
  const kept = new Map<Key, Value>();
  for (const [key, value] of next) {
    const before = previous.get(key);
    const unchanged = before !== undefined && isEqual(before, value);
    kept.set(key, unchanged ? before : value);
    // A key without a value has nothing to compare: it is the same when it had none before.
    same &&= unchanged || (value === undefined && before === undefined && previous.has(key));
  }

  return same ? previous : kept;
};
