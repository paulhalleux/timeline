export { createPlatform } from "./platform/create-platform";
export { PlatformDisposedError } from "./platform/platform-errors";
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
  ActionService,
  ContextService,
  CreatePlatformOptions,
  DiagnosticsService,
  ExtensionService,
  KeymapService,
  MenuService,
  Platform,
  PlatformStatus,
  PluginService,
  SettingsService,
} from "./platform/platform-types";
