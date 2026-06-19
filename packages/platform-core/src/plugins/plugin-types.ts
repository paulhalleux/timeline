import type { OwnedActionService } from "../actions/action-types";
import type { OwnedExtensionService } from "../extensions/extension-types";
import type { OwnedContextService } from "../context/context-types";
import type { OwnedMenuService } from "../menus/menu-types";
import type { OwnedKeymapService } from "../keymap/keymap-types";
import type { OwnedSettingsService } from "../settings/settings-types";
import type { DiagnosticReporter } from "../diagnostics/diagnostic-types";
import type { ContributionOwner } from "../ownership/contribution-owner";

/** @internal */
export const pluginSetup: unique symbol = Symbol("pluginSetup");

/** Any typed plugin definition. */
export type AnyPluginDefinition = PluginDefinition<string, unknown, readonly AnyPluginDefinition[]>;

/** Extracts the public runtime API represented by a plugin token. */
export type PluginPublic<TPlugin> =
  TPlugin extends PluginDefinition<string, infer TPublic, readonly AnyPluginDefinition[]>
    ? TPublic
    : never;

/** Typed accessor restricted to declared direct dependencies. */
export interface DependencyAccessor<TDependencies extends readonly AnyPluginDefinition[]> {
  /** Returns a direct dependency's exact active public API. */
  get<TPlugin extends TDependencies[number]>(plugin: TPlugin): PluginPublic<TPlugin>;
}

/** Stable capabilities provided during plugin activation. */
export interface PluginSetupContext<TDependencies extends readonly AnyPluginDefinition[]> {
  /** Typed direct-dependency access. */
  readonly dependencies: DependencyAccessor<TDependencies>;
  /** Owned typed action registration capability. */
  readonly actions: OwnedActionService;
  /** Ownership scope for stores, subscriptions, and other disposables. */
  readonly owner: ContributionOwner;
  /** Owned typed extension-point contribution capability. */
  readonly extensions: OwnedExtensionService;
  /** Owned typed context writer and binding capability. */
  readonly context: OwnedContextService;
  /** Owned framework-neutral menu contribution capability. */
  readonly menus: OwnedMenuService;
  /** Owned adapter-neutral shortcut registration capability. */
  readonly keymap: OwnedKeymapService;
  /** Owned typed settings hierarchy registration capability. */
  readonly settings: OwnedSettingsService;
  /** Owned structured diagnostic reporting capability. */
  readonly diagnostics: DiagnosticReporter;
  /** Signal aborted when disposal begins during activation. */
  readonly signal: AbortSignal;
}

/** Result of plugin activation. */
export interface PluginSetupResult<TPublic> {
  /** Public API available after successful activation. */
  readonly expose: TPublic;
  /** Optional local cleanup run before owner-managed resource cleanup. */
  readonly dispose?: () => void | Promise<void>;
}

/**
 * Immutable static plugin token.
 *
 * Runtime state is stored per platform instance, never on this definition.
 */
export interface PluginDefinition<
  TId extends string,
  TPublic,
  TDependencies extends readonly AnyPluginDefinition[] = readonly [],
> {
  /** Stable unique identifier used in graph diagnostics. */
  readonly id: TId;
  /** Direct required dependencies. */
  readonly dependencies: TDependencies;
  /** Phantom public type carried by the token. */
  readonly __public?: TPublic;
  /** @internal Activation callback retained behind a symbol. */
  readonly [pluginSetup]: (
    context: PluginSetupContext<TDependencies>,
  ) => PluginSetupResult<TPublic> | Promise<PluginSetupResult<TPublic>>;
}

/** Authoring input accepted by {@link createPlugin}. */
export interface PluginDefinitionInput<
  TId extends string,
  TPublic,
  TDependencies extends readonly AnyPluginDefinition[],
> {
  /** Stable unique plugin identifier. */
  readonly id: TId;
  /** Direct required dependencies. @defaultValue `[]` */
  readonly dependencies?: TDependencies;
  /** Activation callback creating the per-platform public API. */
  readonly setup: (
    context: PluginSetupContext<TDependencies>,
  ) => PluginSetupResult<TPublic> | Promise<PluginSetupResult<TPublic>>;
}

/** Runtime lifecycle state of one installed plugin. */
export type PluginRuntimeStatus =
  | { readonly phase: "installed" }
  | { readonly phase: "activating" }
  | { readonly phase: "active" }
  | {
      readonly phase: "blocked";
      readonly dependencyId: string;
      readonly cause: unknown;
    }
  | { readonly phase: "failed"; readonly error: unknown }
  | { readonly phase: "deactivating" }
  | { readonly phase: "disposed" };
