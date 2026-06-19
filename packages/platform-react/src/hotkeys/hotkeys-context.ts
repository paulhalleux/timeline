import { createContext, useContext } from "react";

import type { ShortcutScopeRegistry } from "./shortcut-scope-registry";

export const ShortcutScopeRegistryContext = createContext<ShortcutScopeRegistry | undefined>(
  undefined,
);

/** Returns the shortcut-scope registry for the current platform React tree. */
export const useShortcutScopeRegistry = (): ShortcutScopeRegistry => {
  const registry = useContext(ShortcutScopeRegistryContext);
  if (!registry) {
    throw new Error("Shortcut scopes require HotkeysProvider");
  }
  return registry;
};
