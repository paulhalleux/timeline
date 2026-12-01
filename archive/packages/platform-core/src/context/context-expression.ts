import type { ContextKey } from "./context-key";

/** Immutable inspectable condition used by platform presentation features. */
export type ContextExpression =
  | ContextKey<boolean>
  | {
      readonly type: "and" | "or";
      readonly operands: readonly ContextExpression[];
    }
  | { readonly type: "not"; readonly operand: ContextExpression }
  | {
      readonly type: "equals" | "notEquals";
      readonly key: ContextKey<unknown>;
      readonly value: unknown;
    }
  | {
      readonly type: "truthy" | "falsy";
      readonly key: ContextKey<unknown>;
    };

/** Creates a conjunction of structural context expressions. */
export const and = (...operands: readonly ContextExpression[]): ContextExpression =>
  Object.freeze({
    type: "and",
    operands: Object.freeze([...operands]),
  });

/** Creates a disjunction of structural context expressions. */
export const or = (...operands: readonly ContextExpression[]): ContextExpression =>
  Object.freeze({
    type: "or",
    operands: Object.freeze([...operands]),
  });

/** Negates a structural context expression. */
export const not = (operand: ContextExpression): ContextExpression =>
  Object.freeze({ type: "not", operand });

/** Compares a typed context key using {@link Object.is}. */
export const equals = <TValue>(key: ContextKey<TValue>, value: TValue): ContextExpression =>
  Object.freeze({ type: "equals" as const, key, value });

/** Negates an {@link equals} comparison. */
export const notEquals = <TValue>(key: ContextKey<TValue>, value: TValue): ContextExpression =>
  Object.freeze({ type: "notEquals" as const, key, value });

/** Tests whether a context value is truthy. */
export const truthy = (key: ContextKey<unknown>): ContextExpression =>
  Object.freeze({ type: "truthy", key });

/** Tests whether a context value is falsy. */
export const falsy = (key: ContextKey<unknown>): ContextExpression =>
  Object.freeze({ type: "falsy", key });
