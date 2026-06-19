import { useCallback, useRef } from "react";
import type { ElementShortcutScope } from "@ptl/platform-core";

import { usePlatform } from "../platform/platform-context";
import { useShortcutScopeRegistry } from "./hotkeys-context";

/** Registers an existing element as the root for one typed shortcut scope. */
export const useShortcutScopeRef = <TElement extends HTMLElement>(
  scope: ElementShortcutScope,
  disabled = false,
): ((element: TElement | null) => void) => {
  const platform = usePlatform();
  const registry = useShortcutScopeRegistry();
  const cleanupRef = useRef<(() => void) | undefined>(undefined);

  return useCallback(
    (element: TElement | null) => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
      platform.keymap.setScopeActive(scope, false);
      if (!element || disabled) return;
      cleanupRef.current = registry.register(scope, element);
      platform.keymap.setScopeActive(scope, true);
    },
    [disabled, platform, registry, scope],
  );
};
