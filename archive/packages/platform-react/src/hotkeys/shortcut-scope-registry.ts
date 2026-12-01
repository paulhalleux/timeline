import type { ElementShortcutScope } from "@ptl/platform-core";

/** Per-tree registry of mounted element shortcut targets. */
export interface ShortcutScopeRegistry {
  register(scope: ElementShortcutScope, element: HTMLElement): () => void;
  getElement(scope: ElementShortcutScope): HTMLElement | undefined;
  subscribe(listener: () => void): () => void;
  getSnapshot(): number;
}

/** Creates an isolated one-element-per-scope registry. */
export const createShortcutScopeRegistry = (): ShortcutScopeRegistry => {
  const elements = new Map<ElementShortcutScope, HTMLElement>();
  const listeners = new Set<() => void>();
  let revision = 0;
  const notify = (): void => {
    revision += 1;
    for (const listener of listeners) listener();
  };

  return {
    register(scope, element) {
      const existing = elements.get(scope);
      if (existing && existing !== element) {
        throw new Error(`Shortcut scope "${scope.id}" already has a mounted root`);
      }
      elements.set(scope, element);
      notify();
      return () => {
        if (elements.get(scope) !== element) return;
        elements.delete(scope);
        notify();
      };
    },
    getElement: (scope) => elements.get(scope),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => revision,
  };
};
