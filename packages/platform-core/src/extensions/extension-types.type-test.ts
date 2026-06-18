import { createExtensionPoint } from "./extension-point";
import type { ExtensionService, OwnedExtensionService } from "./extension-types";

const strings = createExtensionPoint<string>({ id: "strings" });

/**
 * Compile-only assertions for extension-point value inference.
 */
export const assertExtensionTypes = (
  extensions: ExtensionService,
  owned: OwnedExtensionService,
): void => {
  const values: readonly string[] = extensions.getAll(strings);
  const contribution = owned.contribute(strings, "value");
  const value: string = contribution.value;
  void values;
  void value;

  // @ts-expect-error The point accepts strings only.
  owned.contribute(strings, 42);
  // @ts-expect-error Resolved extension snapshots are immutable.
  extensions.getAll(strings).push("other");
};
