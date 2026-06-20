import type { ReadonlyStore } from "@ptl/store";
import type { PersistenceAdapter } from "@ptl/persistence";

import type {
  SettingControlDefinition,
  SettingDefinition,
  SettingsGroupDefinition,
  SettingsPageDefinition,
} from "./settings-definition";

export interface ResolvedSetting {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly value: unknown;
  readonly defaultValue: unknown;
  readonly modified: boolean;
  readonly enabled: boolean;
  readonly visible: true;
  readonly requiresRestart: boolean;
  readonly control: SettingControlDefinition<unknown>;
}

export interface ResolvedSettingsGroup {
  readonly id: string;
  readonly title?: string;
  readonly description?: string;
  readonly settings: readonly ResolvedSetting[];
}

export interface ResolvedSettingsPage {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly renderer?: string;
  readonly groups: readonly ResolvedSettingsGroup[];
  readonly children: readonly ResolvedSettingsPage[];
}

export interface ResolvedSettingsModel {
  readonly pages: readonly ResolvedSettingsPage[];
}

export interface SettingsPersistenceOptions {
  readonly adapter: PersistenceAdapter;
  readonly key?: string;
}

/** Public typed settings value and hierarchy capability. */
export interface SettingsService {
  get<TValue>(setting: SettingDefinition<TValue>): TValue;
  set<TValue>(setting: SettingDefinition<TValue>, value: TValue): void;
  reset<TValue>(setting: SettingDefinition<TValue>): void;
  isModified<TValue>(setting: SettingDefinition<TValue>): boolean;
  select<TValue>(setting: SettingDefinition<TValue>): ReadonlyStore<TValue>;
  selectModel(): ReadonlyStore<ResolvedSettingsModel>;
  batch<TResult>(callback: () => TResult): TResult;
  /** Loads explicit and dormant values from the configured adapter. */
  hydrate(): Promise<void>;
  /** Persists explicit and dormant values to the configured adapter. */
  flush(): Promise<void>;
}

/** Setup-scoped owned settings registration capability. */
export interface OwnedSettingsService extends SettingsService {
  registerPage(page: SettingsPageDefinition): SettingsPageDefinition;
  registerGroup(group: SettingsGroupDefinition): SettingsGroupDefinition;
  register<TValue>(setting: SettingDefinition<TValue>): SettingDefinition<TValue>;
}
