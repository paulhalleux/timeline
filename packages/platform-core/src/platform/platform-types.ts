import type { ReadonlyStore } from "@ptl/store";
import type { ExtensionService } from "../extensions/extension-types";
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
 * Public action definition and execution capability service.
 */
export interface ActionService {}

/**
 * Public context-key and expression capability service.
 */
export interface ContextService {}

/**
 * Public menu definition and resolved-model capability service.
 */
export interface MenuService {}

/**
 * Public keymap definition and resolution capability service.
 */
export interface KeymapService {}

/**
 * Public typed settings capability service.
 */
export interface SettingsService {}

/**
 * Public diagnostics and runtime-inspection capability service.
 */
export interface DiagnosticsService {}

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
}

export type { ExtensionService };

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
}
