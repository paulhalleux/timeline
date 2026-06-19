export { createPlatform } from "./platform/create-platform";
export { PlatformDisposedError } from "./platform/platform-errors";
export {
  createAction,
  createToggleAction,
  type ActionDefinition,
  type ActionDefinitionOptions,
  type ActionHandler,
  type ActionHandlerContext,
  type ActionInput,
  type ActionInvocationSource,
  type ActionResult,
  type LocalizedText,
  type ToggleActionDefinitionOptions,
} from "./actions/action-definition";
export {
  ActionDisabledError,
  DuplicateActionError,
  UnknownActionError,
} from "./actions/action-errors";
export type {
  ActionExecution,
  ActionExecutionOptions,
  ActionService,
  ActionState,
  OwnedActionService,
} from "./actions/action-types";
export {
  createActionMenuItem,
  createMenu,
  createMenuRoot,
  createMenuSeparator,
  createSubmenuMenuItem,
  createToggleMenuItem,
  type ActionMenuItemDefinition,
  type ExplicitSeparatorMenuItemDefinition,
  type MenuDefinition,
  type MenuDefinitionOptions,
  type MenuInputResolver,
  type MenuInputResolverContext,
  type MenuItemDefinition,
  type MenuItemMetadata,
  type SubmenuMenuItemDefinition,
  type ToggleMenuItemDefinition,
} from "./menus/menu-definition";
export {
  DuplicateMenuIdError,
  DuplicateMenuItemIdError,
  MenuItemNotInvokableError,
  UnknownMenuError,
} from "./menus/menu-errors";
export type {
  MenuService,
  OwnedMenuService,
  ResolvedActionMenuItem,
  ResolvedMenuItem,
  ResolvedMenuModel,
  ResolvedSeparatorMenuItem,
  ResolvedSubmenuMenuItem,
} from "./menus/menu-types";
export {
  createElementShortcutScope,
  createShortcut,
  globalShortcutScope,
  type ElementShortcutScope,
  type GlobalShortcutScope,
  type ShortcutDefinition,
  type ShortcutDefinitionOptions,
  type ShortcutInputResolver,
  type ShortcutInputResolverContext,
  type ShortcutScope,
} from "./keymap/shortcut-definition";
export {
  DuplicateShortcutScopeRegistrationError,
  DuplicateShortcutError,
  UnknownShortcutError,
} from "./keymap/keymap-errors";
export type {
  HotkeyAdapter,
  KeymapPersistenceOptions,
  KeymapService,
  OwnedKeymapService,
  ResolvedShortcut,
  ShortcutOverride,
} from "./keymap/keymap-types";
export {
  createSetting,
  createSettingsGroup,
  createSettingsPage,
  type BooleanSettingControl,
  type CustomSettingControl,
  type MultiSelectSettingControl,
  type NumberSettingControl,
  type SelectSettingControl,
  type SettingControlDefinition,
  type SettingDefinition,
  type SettingsGroupDefinition,
  type SettingsPageDefinition,
  type StringSettingControl,
} from "./settings/settings-definition";
export {
  DuplicateSettingsDefinitionError,
  UnknownSettingDefinitionError,
} from "./settings/settings-errors";
export type {
  OwnedSettingsService,
  ResolvedSetting,
  ResolvedSettingsGroup,
  ResolvedSettingsModel,
  ResolvedSettingsPage,
  SettingsPersistenceOptions,
  SettingsService,
} from "./settings/settings-types";
export type {
  Diagnostic,
  DiagnosticHandle,
  DiagnosticInput,
  DiagnosticKind,
  DiagnosticReporter,
  DiagnosticSeverity,
  DiagnosticSource,
  DiagnosticsOptions,
  DiagnosticsService,
} from "./diagnostics/diagnostic-types";
export { DuplicateContextKeyIdError } from "./context/context-errors";
export {
  and,
  equals,
  falsy,
  not,
  notEquals,
  or,
  truthy,
  type ContextExpression,
} from "./context/context-expression";
export { createContextKey, type ContextKey } from "./context/context-key";
export type {
  ContextBinding,
  ContextReader,
  ContextService,
  OwnedContextService,
} from "./context/context-types";
export { createExtensionPoint } from "./extensions/extension-point";
export {
  DerivedContributionError,
  DuplicateDerivedContributionKeyError,
  DuplicateExtensionContributionError,
  DuplicateExtensionPointIdError,
  UnknownExtensionPointError,
} from "./extensions/extension-errors";
export type {
  ExtensionDuplicatePolicy,
  ExtensionPoint,
  ExtensionPointOptions,
  ExtensionValue,
} from "./extensions/extension-point";
export type {
  DerivedContribution,
  DerivedContributionOptions,
  DerivedContributionSource,
  ExtensionContribution,
  ExtensionService,
  ExtensionStoreSource,
  OwnedExtensionService,
} from "./extensions/extension-types";
export { createPlugin } from "./plugins/create-plugin";
export {
  DuplicatePluginIdError,
  MissingPluginDependencyError,
  PlatformStartupError,
  PluginDependencyCycleError,
  PluginNotActiveError,
  PluginSetupError,
} from "./plugins/plugin-errors";
export type {
  AnyPluginDefinition,
  DependencyAccessor,
  PluginDefinition,
  PluginDefinitionInput,
  PluginPublic,
  PluginRuntimeStatus,
  PluginSetupContext,
  PluginSetupResult,
} from "./plugins/plugin-types";
export {
  OwnerDisposedError,
  type ContributionOwner,
  type DisposeCallback,
  type OwnedResource,
} from "./ownership/contribution-owner";
export type {
  CreatePlatformOptions,
  Platform,
  PlatformInspection,
  PlatformStatus,
  PluginService,
} from "./platform/platform-types";
