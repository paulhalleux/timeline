import type { ReadonlyStore } from "@ptl/store";
import type { PersistenceAdapter } from "@ptl/persistence";

import type { ActionDefinition } from "../actions/action-definition";
import type {
  ElementShortcutScope,
  ShortcutDefinition,
  ShortcutScope,
} from "./shortcut-definition";

/** Adapter capability supplied by TanStack-backed UI integration. */
export interface HotkeyAdapter {
  /** Returns a canonical identity for conflict comparison. */
  normalize(hotkey: string): string;
  /** Returns a display-ready label for menus and settings. */
  format(hotkey: string): string;
}

/** Resolved adapter-facing shortcut model. */
export interface ResolvedShortcut {
  readonly id: string;
  readonly definition: ShortcutDefinition<any>;
  readonly action: ActionDefinition<any, any>;
  readonly hotkey: string;
  readonly displayLabel: string;
  readonly scope: ShortcutScope;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly conflicted: boolean;
  readonly preventDefault: boolean;
  readonly stopPropagation: boolean;
}

/** User-editable override for a defined shortcut. */
export type ShortcutOverride =
  | {
      readonly type: "replace";
      readonly hotkey: string;
    }
  | { readonly type: "disable" };

export interface KeymapPersistenceOptions {
  readonly adapter: PersistenceAdapter;
  readonly key?: string;
}

/** Public resolved shortcut and override capability. */
export interface KeymapService {
  /** Returns all current resolved shortcut definitions. */
  readonly shortcuts: ReadonlyStore<readonly ResolvedShortcut[]>;
  /** Returns the resolved model for one registered shortcut. */
  select<TInput>(shortcut: ShortcutDefinition<TInput>): ReadonlyStore<ResolvedShortcut>;
  /** Returns the primary active shortcut for an action, when available. */
  getPrimaryShortcut(action: ActionDefinition<any, any>): ResolvedShortcut | undefined;
  /** Invokes one registered shortcut through the action service. */
  invoke<TInput>(shortcut: ShortcutDefinition<TInput>): Promise<unknown>;
  /** Replaces or disables one shortcut. */
  setOverride<TInput>(shortcut: ShortcutDefinition<TInput>, override: ShortcutOverride): void;
  /** Removes a shortcut override without deleting the dormant value. */
  clearOverride<TInput>(shortcut: ShortcutDefinition<TInput>): void;
  /** Attaches or replaces the adapter normalization/formatting capability. */
  setAdapter(adapter: HotkeyAdapter | undefined): void;
  /** Marks an element scope as mounted or unmounted by the UI adapter. */
  setScopeActive(scope: ElementShortcutScope, active: boolean): void;
  /** Loads active and dormant shortcut overrides. */
  hydrate(): Promise<void>;
  /** Persists all shortcut overrides by shortcut identifier. */
  flush(): Promise<void>;
}

/** Setup-scoped owned shortcut registration capability. */
export interface OwnedKeymapService {
  /** Registers and returns a shortcut token. */
  register<TInput>(shortcut: ShortcutDefinition<TInput>): ShortcutDefinition<TInput>;
}
