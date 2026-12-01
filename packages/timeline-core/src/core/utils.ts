/**
 * A new value, or a function computing it from the current one.
 *
 * @typeParam T - Value type. It must not itself be a function.
 */
export type Updater<T> = T | ((previous: T) => T);

/**
 * @param updater - A value, or a function computing it from the previous one.
 * @returns Whether the updater is a function.
 */
const isUpdaterFunction = <T>(updater: Updater<T>): updater is (previous: T) => T =>
  typeof updater === "function";

/**
 * Applies an updater.
 *
 * @typeParam T - Value type. It must not itself be a function.
 * @param updater - The new value, or a function computing it from the previous one.
 * @param previous - The previous value.
 * @returns The new value.
 */
export const functionalUpdate = <T>(updater: Updater<T>, previous: T): T =>
  isUpdaterFunction(updater) ? updater(previous) : updater;

/**
 * @param value - Any value.
 * @returns Whether it is a list. Unlike `Array.isArray`, it leaves the items `unknown`.
 */
export const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);

/**
 * @param value - Any value.
 * @returns Whether the value is a plain object, such as a map by key.
 */
export const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
  if (typeof value !== "object" || value === null) return false;

  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * @param left - Values.
 * @param right - Other values.
 * @returns Whether both have the same values, in order.
 */
export const isSameList = (left: readonly unknown[], right: readonly unknown[]): boolean =>
  left === right ||
  (left.length === right.length && left.every((value, index) => Object.is(value, right[index])));

/**
 * @param left - A value.
 * @param right - Another value.
 * @returns Whether they hold the same content: the same primitive, or plain objects and arrays
 * whose entries hold the same content, in depth. Other objects, and functions, are the same only
 * when they are one.
 */
export const isSameValue = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) return true;

  if (isList(left)) {
    return (
      isList(right) &&
      left.length === right.length &&
      left.every((item, index) => isSameValue(item, right[index]))
    );
  }

  if (!isPlainObject(left) || !isPlainObject(right)) return false;

  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && isSameValue(left[key], right[key]))
  );
};

/**
 * @param left - A value.
 * @param right - Another value.
 * @returns Whether they are the same, or plain objects or lists of the same values.
 */
export const isSameShallow = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) return true;
  if (isList(left)) return isList(right) && isSameList(left, right);
  if (!isPlainObject(left) || !isPlainObject(right)) return false;

  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && Object.is(left[key], right[key]))
  );
};
