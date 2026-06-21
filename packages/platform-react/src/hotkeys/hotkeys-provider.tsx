import {
  HotkeysProvider as TanStackHotkeysProvider,
  formatForDisplay,
  normalizeHotkey,
  useHotkeys,
  type UseHotkeyDefinition,
} from "@tanstack/react-hotkeys";
import { useStore } from "@ptl/store/react";
import { useEffect, useMemo, useSyncExternalStore, type PropsWithChildren } from "react";

import { usePlatform } from "../platform/platform-context";
import { ShortcutScopeRegistryContext } from "./hotkeys-context";
import { createShortcutScopeRegistry } from "./shortcut-scope-registry";

const shouldYieldToFocusedControl = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.matches("input, textarea, select, button, [role='textbox']") ||
    target.closest(
      "[role='menu'], [role='menubar'], [role='dialog'], [role='listbox'], [data-slot='dropdown-menu-content'], [data-slot='context-menu-content']",
    ) !== null);

const ShortcutRegistrations = ({ children }: PropsWithChildren) => {
  const platform = usePlatform();
  const registry = useMemo(createShortcutScopeRegistry, []);
  const shortcuts = useStore(platform.keymap.shortcuts);
  useSyncExternalStore(registry.subscribe, registry.getSnapshot, registry.getSnapshot);

  useEffect(() => {
    platform.keymap.setAdapter({
      normalize: (hotkey) => normalizeHotkey(hotkey),
      format: (hotkey) => formatForDisplay(hotkey),
    });
    return () => platform.keymap.setAdapter(undefined);
  }, [platform]);

  useHotkeys(
    shortcuts.map((shortcut) => {
      const target =
        shortcut.scope.type === "element" ? registry.getElement(shortcut.scope) : undefined;
      return {
        hotkey: shortcut.hotkey as UseHotkeyDefinition["hotkey"],
        callback: (event) => {
          if (shouldYieldToFocusedControl(event.target)) return;
          if (shortcut.preventDefault) event.preventDefault();
          if (shortcut.stopPropagation) event.stopPropagation();
          void platform.keymap.invoke(shortcut.definition);
        },
        options: {
          enabled: shortcut.active && (shortcut.scope.type === "global" || target !== undefined),
          target,
          preventDefault: false,
          stopPropagation: false,
          meta: {
            name: shortcut.action.title,
            description: shortcut.definition.description,
            shortcutId: shortcut.id,
          },
        },
      };
    }),
  );

  return <ShortcutScopeRegistryContext value={registry}>{children}</ShortcutScopeRegistryContext>;
};

/** Attaches TanStack Hotkeys matching to one platform React tree. */
export const HotkeysProvider = ({ children }: PropsWithChildren) => (
  <TanStackHotkeysProvider>
    <ShortcutRegistrations>{children}</ShortcutRegistrations>
  </TanStackHotkeysProvider>
);
