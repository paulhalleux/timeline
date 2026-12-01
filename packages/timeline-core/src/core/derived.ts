import { createAtom } from "@tanstack/store";

/** A value, held apart from the absence of one. */
interface Box<Value> {
  readonly value: Value;
}

/**
 * Creates a derived value: computed when read, and kept while everything it read stays the same.
 *
 * @typeParam Value - The value.
 * @param compute - Computes it, given the previous one.
 * @param isEqual - Tells whether two values hold the same: the first is then kept.
 * @returns A function reading it.
 * @remarks The value is boxed: atoms take `undefined` for a value not computed yet, and would tell what
 * read it that it changed whenever it is computed again.
 */
export const createDerived = <Value>(
  compute: (previous: Value | undefined) => Value,
  isEqual: (left: Value, right: Value) => boolean = Object.is,
): (() => Value) => {
  const atom = createAtom(
    (previous?: Box<Value>): Box<Value> => ({ value: compute(previous?.value) }),
    { compare: (left, right) => isEqual(left.value, right.value) },
  );

  return () => atom.get().value;
};
