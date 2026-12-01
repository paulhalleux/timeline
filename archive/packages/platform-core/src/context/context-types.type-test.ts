import { createContextKey } from "./context-key";
import type { ContextService } from "./context-types";

const count = createContextKey({ id: "count", defaultValue: 0 });

/** Compile-only assertions for typed context access. */
export const assertContextTypes = (context: ContextService): void => {
  const value: number = context.get(count);
  context.set(count, 1);
  void value;

  // @ts-expect-error The key accepts numbers only.
  context.set(count, "one");
  // @ts-expect-error Context APIs require typed key tokens.
  context.set("count", 1);
};
