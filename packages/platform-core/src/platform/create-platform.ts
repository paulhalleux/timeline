import { createStore } from "@ptl/store";

import { PlatformDisposedError } from "./platform-errors";
import type {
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
} from "./platform-types";

const createEmptyService = <TService extends object>(): TService => Object.freeze({}) as TService;

/**
 * Creates an isolated platform runtime without starting plugin setup.
 *
 * Construction allocates only runtime services and lifecycle state. No plugin
 * setup, dependency validation, browser integration, or UI work occurs until
 * {@link Platform.start}.
 *
 * @param options - Static plugin definitions installed into this instance.
 * @returns A new independent platform runtime.
 */
export const createPlatform = (options: CreatePlatformOptions = {}): Platform => {
  const definitions = [...(options.plugins ?? [])];
  const statusStore = createStore<PlatformStatus>({ phase: "idle" });

  const plugins = createEmptyService<PluginService>();
  const extensions = createEmptyService<ExtensionService>();
  const actions = createEmptyService<ActionService>();
  const context = createEmptyService<ContextService>();
  const menus = createEmptyService<MenuService>();
  const keymap = createEmptyService<KeymapService>();
  const settings = createEmptyService<SettingsService>();
  const diagnostics = createEmptyService<DiagnosticsService>();

  let startPromise: Promise<void> | undefined;
  let disposePromise: Promise<void> | undefined;

  const start = (): Promise<void> => {
    const phase = statusStore.get().phase;
    if (phase === "disposed" || phase === "disposing") {
      return Promise.reject(new PlatformDisposedError());
    }
    if (phase === "ready") return Promise.resolve();
    if (startPromise) return startPromise;

    statusStore.set({ phase: "starting" });
    startPromise = Promise.resolve()
      .then(() => {
        // Plugin graph validation and activation are added by the plugin tasks.
        void definitions;
        statusStore.set({ phase: "ready" });
      })
      .catch((error: unknown) => {
        statusStore.set({ phase: "failed", error });
        throw error;
      })
      .finally(() => {
        startPromise = undefined;
      });

    return startPromise;
  };

  const dispose = (): Promise<void> => {
    if (disposePromise) return disposePromise;
    if (statusStore.get().phase === "disposed") return Promise.resolve();

    disposePromise = (async () => {
      if (startPromise) {
        await startPromise.catch(() => {
          // Failed startup still proceeds through deterministic disposal.
        });
      }

      if (statusStore.get().phase === "disposed") return;
      statusStore.set({ phase: "disposing" });

      try {
        // Reverse plugin deactivation is added by the plugin lifecycle task.
      } finally {
        statusStore.set({ phase: "disposed" });
      }
    })().finally(() => {
      disposePromise = undefined;
    });

    return disposePromise;
  };

  return {
    plugins,
    extensions,
    actions,
    context,
    menus,
    keymap,
    settings,
    diagnostics,
    status: statusStore.readonly(),
    start,
    dispose,
  };
};
