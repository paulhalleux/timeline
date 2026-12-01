import type { ReadonlyStore } from "@ptl/store";
import type { ActionService } from "../actions/action-types";
import type { ContextService } from "../context/context-types";
import type { ExtensionService } from "../extensions/extension-types";
import type { MenuService } from "../menus/menu-types";
import type { KeymapService } from "../keymap/keymap-types";
import type { KeymapPersistenceOptions } from "../keymap/keymap-types";
import type { SettingsPersistenceOptions, SettingsService } from "../settings/settings-types";
import type {
  Diagnostic,
  DiagnosticsOptions,
  DiagnosticsService,
} from "../diagnostics/diagnostic-types";
import type {
  AnyPluginDefinition,
  PluginPublic,
  PluginRuntimeStatus,
} from "../plugins/plugin-types";

/**
 * Observable lifecycle state of a platform instance.
 */
export type PlatformStatus =
  | { readonly phase: "idle" }
  | { readonly phase: "starting" }
  | { readonly phase: "ready" }
  | { readonly phase: "disposing" }
  | { readonly phase: "disposed" }
  | { readonly phase: "failed"; readonly error: unknown };

/**
 * Public plugin capability service.
 *
 * Applications use immutable plugin definitions as typed tokens rather than
 * string-based service-locator keys.
 */
export interface PluginService {
  /**
   * Returns an active plugin's exact public runtime API.
   *
   * @throws {@link PluginNotActiveError} When the plugin is not active.
   */
  get<TPlugin extends AnyPluginDefinition>(plugin: TPlugin): PluginPublic<TPlugin>;

  /** Returns an active plugin API or `undefined`. */
  tryGet<TPlugin extends AnyPluginDefinition>(plugin: TPlugin): PluginPublic<TPlugin> | undefined;

  /** Returns the current runtime status of an installed plugin. */
  getStatus<TPlugin extends AnyPluginDefinition>(plugin: TPlugin): PluginRuntimeStatus | undefined;
}

/**
 * Framework-independent root platform runtime.
 *
 * A platform owns isolated service instances and plugin runtime state. Creation
 * is synchronous; plugin graph validation and activation occur in
 * {@link Platform.start}. Disposal is asynchronous and idempotent.
 */
export interface Platform {
  /** Typed plugin runtime access. */
  readonly plugins: PluginService;
  /** Typed extension-point access. */
  readonly extensions: ExtensionService;
  /** Action registration and execution. */
  readonly actions: ActionService;
  /** Context-key values and expressions. */
  readonly context: ContextService;
  /** Menu definitions and resolved models. */
  readonly menus: MenuService;
  /** Shortcut definitions and resolved keymaps. */
  readonly keymap: KeymapService;
  /** Typed setting definitions and values. */
  readonly settings: SettingsService;
  /** Diagnostics and runtime inspection. */
  readonly diagnostics: DiagnosticsService;

  /** Read-only observable lifecycle status. */
  readonly status: ReadonlyStore<PlatformStatus>;

  /**
   * Validates and activates the configured plugin graph.
   *
   * Concurrent calls share one promise. Calling `start()` after disposal
   * rejects. A ready platform remains ready on subsequent calls.
   */
  start(): Promise<void>;

  /**
   * Deactivates plugins and releases platform-owned resources.
   *
   * Concurrent calls share one promise. Repeated calls after disposal resolve
   * without additional work.
   */
  dispose(): Promise<void>;
  /** Returns an immutable aggregate runtime inspection snapshot. */
  inspect(): PlatformInspection;
}

export interface PlatformInspection {
  readonly status: PlatformStatus;
  readonly plugins: readonly {
    readonly id: string;
    readonly status: PluginRuntimeStatus;
    readonly dependencies: readonly string[];
  }[];
  readonly diagnostics: readonly Diagnostic[];
}

export type {
  ActionService,
  ContextService,
  ExtensionService,
  KeymapService,
  MenuService,
  SettingsService,
  DiagnosticsService,
};

/**
 * Options for constructing an isolated platform instance.
 */
export interface CreatePlatformOptions {
  /**
   * Static plugin definitions to install.
   *
   * Input order does not determine dependency activation order.
   *
   * @defaultValue `[]`
   */
  readonly plugins?: readonly AnyPluginDefinition[];
  /** Optional persistence for explicit and dormant settings values. */
  readonly settingsPersistence?: SettingsPersistenceOptions;
  /** Optional persistence for shortcut overrides. */
  readonly keymapPersistence?: KeymapPersistenceOptions;
  /** Optional structured diagnostic sinks. */
  readonly diagnostics?: DiagnosticsOptions;
}
