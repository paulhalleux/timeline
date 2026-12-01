import { createStore, type WritableStore } from "@ptl/store";

import type { ActionService } from "../actions/action-types";
import type { ContextReader } from "../context/context-types";
import type { DiagnosticReporter } from "../diagnostics/diagnostic-types";
import type { ContributionOwner } from "../ownership/contribution-owner";
import {
  DuplicateShortcutScopeRegistrationError,
  DuplicateShortcutError,
  UnknownShortcutError,
} from "./keymap-errors";
import type {
  HotkeyAdapter,
  KeymapPersistenceOptions,
  KeymapService,
  OwnedKeymapService,
  ResolvedShortcut,
  ShortcutOverride,
} from "./keymap-types";
import type { ElementShortcutScope, ShortcutDefinition } from "./shortcut-definition";

interface ShortcutRecord {
  readonly shortcut: ShortcutDefinition<any>;
  readonly ownerId: string;
  readonly store: WritableStore<ResolvedShortcut>;
  readonly subscriptions: { dispose(): void }[];
}

interface KeymapRuntime {
  readonly service: KeymapService;
  createOwnedService(ownerId: string, owner: ContributionOwner): OwnedKeymapService;
}

const sameResolvedShortcut = (left: ResolvedShortcut, right: ResolvedShortcut): boolean =>
  left.hotkey === right.hotkey &&
  left.displayLabel === right.displayLabel &&
  left.active === right.active &&
  left.disabled === right.disabled &&
  left.conflicted === right.conflicted;

/**
 * Creates the adapter-driven core shortcut and keymap runtime.
 *
 * Core retains TanStack-compatible strings unchanged. Normalization and
 * display formatting are delegated to the currently attached adapter.
 *
 * @param actions - Typed action execution capability.
 * @param context - Read-only context for activation and input resolution.
 * @returns Public keymap and setup-owned registration capabilities.
 * @internal
 */
export const createKeymapRuntime = (
  actions: ActionService,
  context: ContextReader,
  diagnostics: DiagnosticReporter,
  persistence?: KeymapPersistenceOptions,
): KeymapRuntime => {
  const records = new Map<object, ShortcutRecord>();
  const recordsById = new Map<string, ShortcutRecord>();
  const overrides = new Map<string, ShortcutOverride>();
  const activeScopes = new Set<object>();
  const allStore = createStore<readonly ResolvedShortcut[]>(Object.freeze([]), {
    name: "keymap",
  });
  let adapter: HotkeyAdapter | undefined;
  const conflictDiagnosticIds = new Set<string>();

  const requireRecord = <TInput>(shortcut: ShortcutDefinition<TInput>): ShortcutRecord => {
    const record = records.get(shortcut);
    if (!record) throw new UnknownShortcutError(shortcut.id);
    return record;
  };

  const getHotkey = (record: ShortcutRecord): string => {
    const override = overrides.get(record.shortcut.id);
    return override?.type === "replace" ? override.hotkey : record.shortcut.hotkey;
  };

  const isDisabled = (record: ShortcutRecord): boolean =>
    !record.shortcut.enabled || overrides.get(record.shortcut.id)?.type === "disable";

  const isScopeActive = (record: ShortcutRecord): boolean =>
    record.shortcut.scope.type === "global" || activeScopes.has(record.shortcut.scope);

  const conditionActive = (record: ShortcutRecord): boolean =>
    (record.shortcut.when ? context.evaluate(record.shortcut.when) : true) &&
    actions.getState(record.shortcut.action).get().enabled;

  const normalized = (hotkey: string): string => adapter?.normalize(hotkey) ?? hotkey;

  const resolveAll = (): readonly ResolvedShortcut[] => {
    const base = [...records.values()].map((record) => ({
      record,
      hotkey: getHotkey(record),
    }));
    const conflicts = new Set<ShortcutRecord>();

    for (let leftIndex = 0; leftIndex < base.length; leftIndex += 1) {
      const left = base[leftIndex]!;
      if (isDisabled(left.record) || !conditionActive(left.record)) continue;
      for (let rightIndex = leftIndex + 1; rightIndex < base.length; rightIndex += 1) {
        const right = base[rightIndex]!;
        if (isDisabled(right.record) || !conditionActive(right.record)) {
          continue;
        }
        if (
          normalized(left.hotkey) === normalized(right.hotkey) &&
          left.record.shortcut.scope === right.record.shortcut.scope
        ) {
          conflicts.add(left.record);
          conflicts.add(right.record);
        }
      }
    }

    const nextConflictIds = new Set<string>();
    const conflictGroups = new Map<string, string[]>();
    for (const entry of base) {
      if (!conflicts.has(entry.record)) continue;
      const key = `${normalized(entry.hotkey)}:${entry.record.shortcut.scope.id}`;
      const ids = conflictGroups.get(key) ?? [];
      ids.push(entry.record.shortcut.id);
      conflictGroups.set(key, ids);
    }
    for (const [key, bindingIds] of conflictGroups) {
      const id = `keymap.conflict:${key}`;
      nextConflictIds.add(id);
      diagnostics.report({
        id,
        code: "keybinding-conflict",
        severity: "warning",
        source: "keymap",
        kind: "active",
        message: `${key.split(":")[0]} is assigned to multiple active actions`,
        details: { bindingIds: Object.freeze(bindingIds) },
      });
    }
    for (const id of conflictDiagnosticIds) {
      if (!nextConflictIds.has(id)) diagnostics.clear(id);
    }
    conflictDiagnosticIds.clear();
    for (const id of nextConflictIds) conflictDiagnosticIds.add(id);

    return Object.freeze(
      base.map(({ record, hotkey }) =>
        Object.freeze({
          id: record.shortcut.id,
          definition: record.shortcut,
          action: record.shortcut.action,
          hotkey,
          displayLabel: adapter?.format(hotkey) ?? hotkey,
          scope: record.shortcut.scope,
          active: !isDisabled(record) && isScopeActive(record) && conditionActive(record),
          disabled: isDisabled(record),
          conflicted: conflicts.has(record),
          preventDefault: record.shortcut.preventDefault,
          stopPropagation: record.shortcut.stopPropagation,
        }),
      ),
    );
  };

  const flush = (): void => {
    const resolved = resolveAll();
    allStore.set(resolved);
    for (const model of resolved) {
      recordsById.get(model.id)?.store.set(model);
    }
  };

  const unregister = (shortcut: ShortcutDefinition<any>): void => {
    const record = records.get(shortcut);
    if (!record) return;
    records.delete(shortcut);
    recordsById.delete(shortcut.id);
    for (const subscription of record.subscriptions) {
      subscription.dispose();
    }
    record.store.dispose();
    flush();
  };

  const register = <TInput>(
    ownerId: string,
    owner: ContributionOwner,
    shortcut: ShortcutDefinition<TInput>,
  ): ShortcutDefinition<TInput> => {
    if (records.has(shortcut)) return shortcut;
    const existing = recordsById.get(shortcut.id);
    if (existing) {
      throw new DuplicateShortcutError(shortcut.id, existing.ownerId, ownerId);
    }
    actions.getState(shortcut.action);
    const placeholder = Object.freeze({
      id: shortcut.id,
      definition: shortcut,
      action: shortcut.action,
      hotkey: shortcut.hotkey,
      displayLabel: shortcut.hotkey,
      scope: shortcut.scope,
      active: false,
      disabled: !shortcut.enabled,
      conflicted: false,
      preventDefault: shortcut.preventDefault,
      stopPropagation: shortcut.stopPropagation,
    });
    const subscriptions = [
      actions.getState(shortcut.action).subscribeNotify(flush),
      ...(shortcut.when ? [context.select(shortcut.when).subscribeNotify(flush)] : []),
    ];
    const record: ShortcutRecord = {
      shortcut,
      ownerId,
      subscriptions,
      store: createStore(placeholder, {
        equality: sameResolvedShortcut,
        name: `shortcut:${shortcut.id}`,
      }),
    };
    records.set(shortcut, record);
    recordsById.set(shortcut.id, record);
    owner.add(() => unregister(shortcut));
    flush();
    return shortcut;
  };

  const service: KeymapService = Object.freeze({
    shortcuts: allStore.readonly(),

    select<TInput>(shortcut: ShortcutDefinition<TInput>) {
      return requireRecord(shortcut).store.readonly();
    },

    getPrimaryShortcut(action: import("../actions/action-definition").ActionDefinition<any, any>) {
      return allStore
        .get()
        .find((shortcut) => shortcut.action === action && !shortcut.disabled && shortcut.active);
    },

    async invoke<TInput>(shortcut: ShortcutDefinition<TInput>): Promise<unknown> {
      const resolved = requireRecord(shortcut).store.get();
      if (!resolved.active) {
        throw new UnknownShortcutError(shortcut.id);
      }
      const input =
        typeof shortcut.input === "function"
          ? (shortcut.input as (input: { context: ContextReader }) => TInput)({ context })
          : shortcut.input;
      if (input === undefined) {
        return actions.execute(shortcut.action as never, {
          source: {
            type: "keybinding",
            keybindingId: shortcut.id,
          },
        });
      }
      return actions.execute(shortcut.action as never, input as never, {
        source: { type: "keybinding", keybindingId: shortcut.id },
      });
    },

    setOverride<TInput>(shortcut: ShortcutDefinition<TInput>, override: ShortcutOverride): void {
      overrides.set(shortcut.id, override);
      flush();
    },

    clearOverride<TInput>(shortcut: ShortcutDefinition<TInput>): void {
      overrides.delete(shortcut.id);
      flush();
    },

    setAdapter(nextAdapter: HotkeyAdapter | undefined): void {
      adapter = nextAdapter;
      flush();
    },

    setScopeActive(scope: ElementShortcutScope, active: boolean): void {
      if (active && activeScopes.has(scope)) {
        throw new DuplicateShortcutScopeRegistrationError(scope.id);
      }
      if (active) activeScopes.add(scope);
      else activeScopes.delete(scope);
      flush();
    },

    async hydrate(): Promise<void> {
      if (!persistence) return;
      const record = await persistence.adapter.read<{
        overrides?: Record<string, ShortcutOverride>;
      }>(persistence.key ?? "platform.keymap");
      overrides.clear();
      for (const [id, override] of Object.entries(record?.value.overrides ?? {})) {
        overrides.set(id, override);
      }
      flush();
    },

    async flush(): Promise<void> {
      if (!persistence) return;
      await persistence.adapter.write(persistence.key ?? "platform.keymap", {
        version: 1,
        value: { overrides: Object.fromEntries(overrides) },
      });
    },
  });

  return {
    service,
    createOwnedService(ownerId, owner): OwnedKeymapService {
      return Object.freeze({
        register<TInput>(shortcut: ShortcutDefinition<TInput>): ShortcutDefinition<TInput> {
          return register(ownerId, owner, shortcut);
        },
      });
    },
  };
};
