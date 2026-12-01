import { createStore, type WritableStore } from "@ptl/store";

import type { ContextReader } from "../context/context-types";
import type { DiagnosticReporter } from "../diagnostics/diagnostic-types";
import type { ContributionOwner } from "../ownership/contribution-owner";
import { DuplicateSettingsDefinitionError, UnknownSettingDefinitionError } from "./settings-errors";
import type {
  SettingDefinition,
  SettingsGroupDefinition,
  SettingsPageDefinition,
} from "./settings-definition";
import type {
  OwnedSettingsService,
  ResolvedSetting,
  ResolvedSettingsGroup,
  ResolvedSettingsModel,
  ResolvedSettingsPage,
  SettingsPersistenceOptions,
  SettingsService,
} from "./settings-types";

interface DefinitionRecord<TDefinition> {
  readonly definition: TDefinition;
  readonly ownerId: string;
  readonly insertionOrder: number;
}

interface SettingRecord<TValue> extends DefinitionRecord<SettingDefinition<TValue>> {
  readonly store: WritableStore<TValue>;
  readonly subscriptions: { dispose(): void }[];
}

interface SettingsRuntime {
  readonly service: SettingsService;
  createOwnedService(ownerId: string, owner: ContributionOwner): OwnedSettingsService;
}

/**
 * Creates the per-platform settings hierarchy, value, and persistence runtime.
 *
 * @param context - Read-only context for visibility and enabled conditions.
 * @param persistence - Optional explicit-value persistence adapter.
 * @returns Public settings and setup-owned registration capabilities.
 * @internal
 */
export const createSettingsRuntime = (
  context: ContextReader,
  persistence?: SettingsPersistenceOptions,
  diagnostics?: DiagnosticReporter,
): SettingsRuntime => {
  const pages = new Map<object, DefinitionRecord<SettingsPageDefinition>>();
  const groups = new Map<object, DefinitionRecord<SettingsGroupDefinition>>();
  const settings = new Map<object, SettingRecord<unknown>>();
  const ids = new Map<string, DefinitionRecord<unknown>>();
  const explicitValues = new Map<string, unknown>();
  const dormantValues = new Map<string, unknown>();
  const modelStore = createStore<ResolvedSettingsModel>(
    Object.freeze({ pages: Object.freeze([]) }),
    { name: "settings-model" },
  );
  let insertionOrder = 0;
  let batchDepth = 0;
  let dirty = false;

  const requireSetting = <TValue>(setting: SettingDefinition<TValue>): SettingRecord<TValue> => {
    const record = settings.get(setting);
    if (!record) throw new UnknownSettingDefinitionError(setting.id);
    return record as SettingRecord<TValue>;
  };

  const validate = <TValue>(setting: SettingDefinition<TValue>, value: unknown): TValue =>
    setting.validate ? setting.validate(value) : (value as TValue);

  const resolveSetting = (record: SettingRecord<unknown>): ResolvedSetting | undefined => {
    const setting = record.definition;
    if (setting.visible && !context.evaluate(setting.visible)) return undefined;
    return Object.freeze({
      id: setting.id,
      title: setting.title,
      description: setting.description,
      value: record.store.get(),
      defaultValue: setting.defaultValue,
      modified: explicitValues.has(setting.id),
      enabled: setting.enabled ? context.evaluate(setting.enabled) : true,
      visible: true as const,
      requiresRestart: setting.requiresRestart ?? false,
      control: setting.control as never,
    });
  };

  const resolveGroup = (
    record: DefinitionRecord<SettingsGroupDefinition>,
  ): ResolvedSettingsGroup | undefined => {
    const group = record.definition;
    if (group.when && !context.evaluate(group.when)) return undefined;
    const resolvedSettings = [...settings.values()]
      .filter((setting) => setting.definition.group === group)
      .sort((left, right) => left.insertionOrder - right.insertionOrder)
      .map(resolveSetting)
      .filter((setting): setting is ResolvedSetting => setting !== undefined);
    if (resolvedSettings.length === 0) return undefined;
    return Object.freeze({
      id: group.id,
      title: group.title,
      description: group.description,
      settings: Object.freeze(resolvedSettings),
    });
  };

  const resolvePage = (
    record: DefinitionRecord<SettingsPageDefinition>,
  ): ResolvedSettingsPage | undefined => {
    const page = record.definition;
    if (page.when && !context.evaluate(page.when)) return undefined;
    const resolvedGroups = [...groups.values()]
      .filter((group) => group.definition.page === page)
      .sort(
        (left, right) =>
          (left.definition.order ?? 0) - (right.definition.order ?? 0) ||
          left.insertionOrder - right.insertionOrder,
      )
      .map(resolveGroup)
      .filter((group): group is ResolvedSettingsGroup => group !== undefined);
    const children = [...pages.values()]
      .filter((child) => child.definition.parent === page)
      .sort(
        (left, right) =>
          (left.definition.order ?? 0) - (right.definition.order ?? 0) ||
          left.insertionOrder - right.insertionOrder,
      )
      .map(resolvePage)
      .filter((child): child is ResolvedSettingsPage => child !== undefined);
    if (resolvedGroups.length === 0 && children.length === 0 && !page.renderer) {
      return undefined;
    }
    return Object.freeze({
      id: page.id,
      title: page.title,
      description: page.description,
      renderer: page.renderer,
      groups: Object.freeze(resolvedGroups),
      children: Object.freeze(children),
    });
  };

  const flushModel = (): void => {
    dirty = false;
    const resolvedPages = [...pages.values()]
      .filter((page) => page.definition.parent === undefined)
      .sort(
        (left, right) =>
          (left.definition.order ?? 0) - (right.definition.order ?? 0) ||
          left.insertionOrder - right.insertionOrder,
      )
      .map(resolvePage)
      .filter((page): page is ResolvedSettingsPage => page !== undefined);
    modelStore.set(Object.freeze({ pages: Object.freeze(resolvedPages) }));
  };

  const markDirty = (): void => {
    if (batchDepth > 0) {
      dirty = true;
      return;
    }
    flushModel();
  };

  const batch = <TResult>(callback: () => TResult): TResult => {
    batchDepth += 1;
    try {
      return callback();
    } finally {
      batchDepth -= 1;
      if (batchDepth === 0 && dirty) flushModel();
    }
  };

  const assertUnique = (id: string, ownerId: string): void => {
    const existing = ids.get(id);
    if (existing) {
      throw new DuplicateSettingsDefinitionError(id, existing.ownerId, ownerId);
    }
  };

  const unregister = (definition: object, id: string): void => {
    const setting = settings.get(definition);
    if (setting) {
      settings.delete(definition);
      diagnostics?.clear(`settings.persisted-invalid:${id}`);
      for (const subscription of setting.subscriptions) subscription.dispose();
      setting.store.dispose();
    }
    pages.delete(definition);
    groups.delete(definition);
    ids.delete(id);
    markDirty();
  };

  const service: SettingsService = Object.freeze({
    get<TValue>(setting: SettingDefinition<TValue>): TValue {
      return requireSetting(setting).store.get();
    },
    set<TValue>(setting: SettingDefinition<TValue>, input: TValue): void {
      const record = requireSetting(setting);
      let value: TValue;
      try {
        value = validate(setting, input);
      } catch (error) {
        diagnostics?.report({
          id: `settings.validation:${setting.id}:${Date.now()}`,
          code: "setting-validation-failed",
          severity: "error",
          source: "settings",
          kind: "event",
          message: `Setting "${setting.id}" rejected a value`,
          pluginId: record.ownerId,
          details: { settingId: setting.id, error },
        });
        throw error;
      }
      explicitValues.set(setting.id, value);
      dormantValues.delete(setting.id);
      record.store.set(value);
      markDirty();
    },
    reset<TValue>(setting: SettingDefinition<TValue>): void {
      const record = requireSetting(setting);
      explicitValues.delete(setting.id);
      dormantValues.delete(setting.id);
      record.store.set(setting.defaultValue);
      markDirty();
    },
    isModified<TValue>(setting: SettingDefinition<TValue>): boolean {
      requireSetting(setting);
      return explicitValues.has(setting.id);
    },
    select<TValue>(setting: SettingDefinition<TValue>) {
      return requireSetting(setting).store.readonly();
    },
    selectModel() {
      return modelStore.readonly();
    },
    batch,
    async hydrate(): Promise<void> {
      if (!persistence) return;
      const record = await persistence.adapter.read<{
        values?: Record<string, unknown>;
      }>(persistence.key ?? "platform.settings");
      const raw = record?.value.values ?? {};
      batch(() => {
        for (const [id, value] of Object.entries(raw)) {
          const known = [...settings.values()].find((setting) => setting.definition.id === id);
          if (!known) {
            dormantValues.set(id, value);
            continue;
          }
          try {
            const validated = validate(known.definition, value);
            explicitValues.set(id, validated);
            known.store.set(validated);
            diagnostics?.clear(`settings.persisted-invalid:${id}`);
          } catch {
            dormantValues.set(id, value);
            diagnostics?.report({
              id: `settings.persisted-invalid:${id}`,
              code: "invalid-persisted-setting",
              severity: "warning",
              source: "settings",
              kind: "active",
              message: `Persisted value for setting "${id}" is invalid`,
              pluginId: known.ownerId,
              details: { settingId: id },
            });
          }
        }
        markDirty();
      });
    },
    async flush(): Promise<void> {
      if (!persistence) return;
      await persistence.adapter.write(persistence.key ?? "platform.settings", {
        version: 1,
        value: {
          values: Object.fromEntries([...dormantValues, ...explicitValues]),
        },
      });
    },
  });

  return {
    service,
    createOwnedService(ownerId, owner): OwnedSettingsService {
      const ownedDefinitions = new Map<object, string>();
      owner.add(() => {
        batch(() => {
          for (const [definition, id] of ownedDefinitions) {
            unregister(definition, id);
          }
          ownedDefinitions.clear();
        });
      });
      const add = <TDefinition extends { id: string }>(
        map: Map<object, DefinitionRecord<TDefinition>>,
        definition: TDefinition,
      ): TDefinition => {
        if (map.has(definition)) return definition;
        assertUnique(definition.id, ownerId);
        const record = {
          definition,
          ownerId,
          insertionOrder: insertionOrder++,
        };
        map.set(definition, record);
        ids.set(definition.id, record as DefinitionRecord<unknown>);
        ownedDefinitions.set(definition, definition.id);
        markDirty();
        return definition;
      };
      return Object.freeze({
        ...service,
        registerPage(page: SettingsPageDefinition) {
          return add(pages, page);
        },
        registerGroup(group: SettingsGroupDefinition) {
          return add(groups, group);
        },
        register<TValue>(setting: SettingDefinition<TValue>) {
          if (settings.has(setting)) return setting;
          assertUnique(setting.id, ownerId);
          const dormant = dormantValues.get(setting.id);
          let value = setting.defaultValue;
          if (dormant !== undefined) {
            try {
              value = validate(setting, dormant);
              explicitValues.set(setting.id, value);
              dormantValues.delete(setting.id);
            } catch {
              // Preserve invalid dormant data and use the definition default.
            }
          }
          const subscriptions = [
            ...(setting.visible
              ? [context.select(setting.visible).subscribeNotify(markDirty)]
              : []),
            ...(setting.enabled
              ? [context.select(setting.enabled).subscribeNotify(markDirty)]
              : []),
          ];
          const record: SettingRecord<TValue> = {
            definition: setting,
            ownerId,
            insertionOrder: insertionOrder++,
            subscriptions,
            store: createStore(value, { name: `setting:${setting.id}` }),
          };
          settings.set(setting, record as SettingRecord<unknown>);
          ids.set(setting.id, record as DefinitionRecord<unknown>);
          ownedDefinitions.set(setting, setting.id);
          markDirty();
          return setting;
        },
      });
    },
  };
};
