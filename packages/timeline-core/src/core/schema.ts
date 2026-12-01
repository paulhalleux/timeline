import type { StandardSchemaV1 } from "@standard-schema/spec";

import { TimelineUsageError } from "./errors.ts";

/**
 * Validates a value with a schema.
 *
 * @param schema - Any synchronous Standard Schema validator, such as Zod or Valibot.
 * @param value - The value.
 * @returns The messages of the issues found; none when the value is accepted.
 * @throws TimelineUsageError when the schema validates asynchronously.
 */
export const validateWith = (
  schema: StandardSchemaV1 | undefined,
  value: unknown,
): readonly string[] => {
  const result = schema?.["~standard"].validate(value);
  if (result === undefined) return [];

  if (result instanceof Promise) {
    throw new TimelineUsageError(
      "A schema must be synchronous: parse at the boundary of the application instead.",
    );
  }

  return (result.issues ?? []).map((issue) => issue.message);
};
