import type { LocalizedText } from "../actions/action-definition";
import type { ContextExpression } from "../context/context-expression";

/** Immutable IDE-style settings page token. */
export interface SettingsPageDefinition {
  readonly id: string;
  readonly title: LocalizedText;
  readonly parent?: SettingsPageDefinition;
  readonly description?: LocalizedText;
  readonly order?: number;
  readonly when?: ContextExpression;
  /** Optional adapter-neutral custom page renderer. */
  readonly renderer?: string;
}

/** Immutable settings group token. */
export interface SettingsGroupDefinition {
  readonly id: string;
  readonly title?: LocalizedText;
  readonly page: SettingsPageDefinition;
  readonly description?: LocalizedText;
  readonly order?: number;
  readonly when?: ContextExpression;
}

export interface BooleanSettingControl {
  readonly type: "boolean";
}
export interface StringSettingControl {
  readonly type: "string";
  readonly placeholder?: string;
}
export interface NumberSettingControl {
  readonly type: "number";
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
}
export interface SelectSettingControl<TValue> {
  readonly type: "select";
  readonly options: readonly {
    readonly value: TValue;
    readonly title: LocalizedText;
  }[];
}
export interface MultiSelectSettingControl<TValue> {
  readonly type: "multiSelect";
  readonly options: readonly {
    readonly value: TValue;
    readonly title: LocalizedText;
  }[];
}
export interface CustomSettingControl {
  readonly type: "custom";
  readonly renderer: string;
}

/** Adapter-neutral control metadata for one typed setting. */
export type SettingControlDefinition<TValue> =
  | BooleanSettingControl
  | StringSettingControl
  | NumberSettingControl
  | SelectSettingControl<TValue>
  | MultiSelectSettingControl<TValue extends readonly (infer TItem)[] ? TItem : never>
  | CustomSettingControl;

/** Immutable typed setting token. */
export interface SettingDefinition<TValue> {
  readonly id: string;
  readonly title: LocalizedText;
  readonly description?: LocalizedText;
  readonly group: SettingsGroupDefinition;
  readonly defaultValue: TValue;
  readonly control: SettingControlDefinition<TValue>;
  readonly validate?: (value: unknown) => TValue;
  readonly enabled?: ContextExpression;
  readonly visible?: ContextExpression;
  readonly requiresRestart?: boolean;
  readonly __value?: TValue;
}

const assertId = (id: string, kind: string): void => {
  if (id.length === 0) throw new TypeError(`${kind} id must not be empty`);
};

/** Creates an immutable settings-page token. */
export const createSettingsPage = (options: SettingsPageDefinition): SettingsPageDefinition => {
  assertId(options.id, "Settings page");
  return Object.freeze({ ...options });
};

/** Creates an immutable settings-group token. */
export const createSettingsGroup = (options: SettingsGroupDefinition): SettingsGroupDefinition => {
  assertId(options.id, "Settings group");
  return Object.freeze({ ...options });
};

/** Creates an immutable typed setting token. */
export const createSetting = <TValue>(
  options: SettingDefinition<TValue>,
): SettingDefinition<TValue> => {
  assertId(options.id, "Setting");
  return Object.freeze({
    ...options,
    control: Object.freeze(options.control),
  });
};
