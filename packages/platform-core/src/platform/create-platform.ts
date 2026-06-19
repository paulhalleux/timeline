import { createStore } from "@ptl/store";

import { createActionRuntime } from "../actions/create-action-runtime";
import { createContextRuntime } from "../context/create-context-runtime";
import { createExtensionRuntime } from "../extensions/create-extension-runtime";
import { createMenuRuntime } from "../menus/create-menu-runtime";
import { createKeymapRuntime } from "../keymap/create-keymap-runtime";
import { createSettingsRuntime } from "../settings/create-settings-runtime";
import { createDiagnosticsRuntime } from "../diagnostics/create-diagnostics-runtime";
import { createContributionOwner } from "../ownership/contribution-owner";
import { buildPluginActivationOrder } from "../plugins/plugin-graph";
import {
  PlatformStartupError,
  PluginNotActiveError,
  PluginSetupError,
} from "../plugins/plugin-errors";
import {
  pluginSetup,
  type AnyPluginDefinition,
  type PluginPublic,
  type PluginRuntimeStatus,
} from "../plugins/plugin-types";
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

interface PluginRuntimeRecord {
  readonly definition: AnyPluginDefinition;
  status: PluginRuntimeStatus;
  publicApi?: unknown;
  owner?: ReturnType<typeof createContributionOwner>;
  dispose?: () => void | Promise<void>;
}

/**
 * Creates an isolated platform runtime without starting plugin setup.
 *
 * Construction allocates only runtime services and lifecycle state. Dependency
 * validation and plugin activation occur in {@link Platform.start}.
 *
 * @param options - Static plugin definitions installed into this instance.
 * @returns A new independent platform runtime.
 */
export const createPlatform = (options: CreatePlatformOptions = {}): Platform => {
  const definitions = [...(options.plugins ?? [])];
  const statusStore = createStore<PlatformStatus>({ phase: "idle" });
  const records = new Map<AnyPluginDefinition, PluginRuntimeRecord>();
  const activationOrder: PluginRuntimeRecord[] = [];

  const extensionRuntime = createExtensionRuntime();
  const contextRuntime = createContextRuntime();
  const diagnosticsRuntime = createDiagnosticsRuntime(options.diagnostics);
  const actionRuntime = createActionRuntime(
    contextRuntime.reader,
    diagnosticsRuntime.systemReporter,
  );
  const keymapRuntime = createKeymapRuntime(
    actionRuntime.service,
    contextRuntime.reader,
    diagnosticsRuntime.systemReporter,
    options.keymapPersistence,
  );
  const settingsRuntime = createSettingsRuntime(
    contextRuntime.reader,
    options.settingsPersistence,
    diagnosticsRuntime.systemReporter,
  );
  const menuRuntime = createMenuRuntime(
    actionRuntime.service,
    contextRuntime.reader,
    extensionRuntime.service,
    keymapRuntime.service,
  );

  const plugins: PluginService = Object.freeze({
    get<TPlugin extends AnyPluginDefinition>(plugin: TPlugin): PluginPublic<TPlugin> {
      const record = records.get(plugin);
      if (record?.status.phase !== "active") {
        throw new PluginNotActiveError(plugin.id, record?.status);
      }
      return record.publicApi as PluginPublic<TPlugin>;
    },

    tryGet<TPlugin extends AnyPluginDefinition>(
      plugin: TPlugin,
    ): PluginPublic<TPlugin> | undefined {
      const record = records.get(plugin);
      return record?.status.phase === "active"
        ? (record.publicApi as PluginPublic<TPlugin>)
        : undefined;
    },

    getStatus<TPlugin extends AnyPluginDefinition>(
      plugin: TPlugin,
    ): PluginRuntimeStatus | undefined {
      return records.get(plugin)?.status;
    },
  });

  const extensions: ExtensionService = extensionRuntime.service;
  const actions: ActionService = actionRuntime.service;
  const context: ContextService = contextRuntime.service;
  const menus: MenuService = menuRuntime.service;
  const keymap: KeymapService = keymapRuntime.service;
  const settings: SettingsService = settingsRuntime.service;
  const diagnostics: DiagnosticsService = diagnosticsRuntime.service;

  let startPromise: Promise<void> | undefined;
  let disposePromise: Promise<void> | undefined;
  let startupAbortController: AbortController | undefined;

  const disposeRecord = async (record: PluginRuntimeRecord): Promise<void> => {
    if (record.status.phase === "disposed" || record.status.phase === "installed") {
      record.status = { phase: "disposed" };
      record.publicApi = undefined;
      return;
    }

    record.status = { phase: "deactivating" };
    const errors: unknown[] = [];

    try {
      await record.dispose?.();
    } catch (error) {
      errors.push(error);
    } finally {
      try {
        await record.owner?.dispose();
      } catch (error) {
        errors.push(error);
      }
      record.publicApi = undefined;
      record.status = { phase: "disposed" };
    }

    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) {
      throw new AggregateError(errors, `Failed to dispose plugin "${record.definition.id}"`);
    }
  };

  const start = (): Promise<void> => {
    const phase = statusStore.get().phase;
    if (startPromise) return startPromise;
    if (phase === "disposed" || phase === "disposing") {
      return Promise.reject(new PlatformDisposedError());
    }
    if (phase === "ready") return Promise.resolve();

    statusStore.set({ phase: "starting" });
    startupAbortController = new AbortController();

    startPromise = (async () => {
      const orderedDefinitions = buildPluginActivationOrder(definitions);
      records.clear();
      activationOrder.length = 0;

      for (const definition of orderedDefinitions) {
        records.set(definition, {
          definition,
          status: { phase: "installed" },
        });
      }

      const failures = new Map<string, PluginRuntimeStatus>();

      for (const definition of orderedDefinitions) {
        const record = records.get(definition);
        if (!record) continue;

        const blockedDependency = definition.dependencies.find(
          (dependency) => records.get(dependency)?.status.phase !== "active",
        );
        if (blockedDependency) {
          const dependencyStatus = records.get(blockedDependency)?.status;
          record.status = {
            phase: "blocked",
            dependencyId: blockedDependency.id,
            cause: dependencyStatus,
          };
          failures.set(definition.id, record.status);
          continue;
        }

        record.status = { phase: "activating" };
        record.owner = createContributionOwner(`plugin:${definition.id}`);
        const ownedExtensions = extensionRuntime.createOwnedService(definition.id, record.owner);
        const ownedContext = contextRuntime.createOwnedService(record.owner);
        const declaredDependencies = new Set(definition.dependencies);
        const dependencies = {
          get(dependency: AnyPluginDefinition) {
            if (!declaredDependencies.has(dependency)) {
              throw new PluginNotActiveError(dependency.id);
            }
            const dependencyRecord = records.get(dependency);
            if (dependencyRecord?.status.phase !== "active") {
              throw new PluginNotActiveError(dependency.id, dependencyRecord?.status);
            }
            return dependencyRecord.publicApi as never;
          },
        };
        const ownedActions = actionRuntime.createOwnedService(
          definition.id,
          record.owner,
          dependencies,
        );
        const ownedMenus = menuRuntime.createOwnedService(definition.id, record.owner);
        const ownedKeymap = keymapRuntime.createOwnedService(definition.id, record.owner);
        const ownedSettings = settingsRuntime.createOwnedService(definition.id, record.owner);
        const ownedDiagnostics = diagnosticsRuntime.createOwnedReporter(
          definition.id,
          record.owner,
        );

        try {
          const result = await definition[pluginSetup]({
            actions: ownedActions,
            context: ownedContext,
            dependencies,
            diagnostics: ownedDiagnostics,
            extensions: ownedExtensions,
            keymap: ownedKeymap,
            menus: ownedMenus,
            owner: record.owner,
            settings: ownedSettings,
            signal: startupAbortController.signal,
          });
          extensionRuntime.registerExposedPoints(definition.id, record.owner, result.expose);
          contextRuntime.registerExposedKeys(definition.id, record.owner, result.expose);
          menuRuntime.registerExposedMenus(definition.id, record.owner, result.expose);
          record.publicApi = result.expose;
          record.dispose = result.dispose;
          record.status = { phase: "active" };
          activationOrder.push(record);
        } catch (error) {
          const cleanupErrors: unknown[] = [];
          try {
            await record.owner.dispose();
          } catch (cleanupError) {
            if (cleanupError instanceof AggregateError) {
              cleanupErrors.push(...cleanupError.errors);
            } else {
              cleanupErrors.push(cleanupError);
            }
          }
          record.publicApi = undefined;
          record.dispose = undefined;
          const setupError = new PluginSetupError(definition.id, error, cleanupErrors);
          record.status = { phase: "failed", error: setupError };
          failures.set(definition.id, record.status);
          diagnosticsRuntime.systemReporter.report({
            id: `plugin.activation:${definition.id}:${Date.now()}`,
            code: "plugin-activation-failed",
            severity: "error",
            source: "plugins",
            kind: "event",
            message: `Plugin "${definition.id}" failed to activate`,
            pluginId: definition.id,
            details: { error: setupError },
          });
        }
      }

      if (failures.size > 0) {
        const cleanupErrors: unknown[] = [];
        for (const record of activationOrder.toReversed()) {
          try {
            await disposeRecord(record);
          } catch (error) {
            cleanupErrors.push(error);
          }
        }
        activationOrder.length = 0;

        const startupError = new PlatformStartupError(failures);
        if (cleanupErrors.length > 0) {
          throw new AggregateError(
            [startupError, ...cleanupErrors],
            "Platform startup and rollback failed",
          );
        }
        throw startupError;
      }

      statusStore.set({ phase: "ready" });
    })()
      .catch((error: unknown) => {
        statusStore.set({ phase: "failed", error });
        throw error;
      })
      .finally(() => {
        startupAbortController = undefined;
        startPromise = undefined;
      });

    return startPromise;
  };

  const dispose = (): Promise<void> => {
    if (disposePromise) return disposePromise;
    if (statusStore.get().phase === "disposed") return Promise.resolve();

    disposePromise = (async () => {
      startupAbortController?.abort();
      if (startPromise) {
        await startPromise.catch(() => {
          // Failed startup still proceeds through deterministic disposal.
        });
      }

      if (statusStore.get().phase === "disposed") return;
      statusStore.set({ phase: "disposing" });

      const errors: unknown[] = [];
      try {
        for (const record of activationOrder.toReversed()) {
          try {
            await disposeRecord(record);
          } catch (error) {
            errors.push(error);
          }
        }
        activationOrder.length = 0;
      } finally {
        statusStore.set({ phase: "disposed" });
      }

      if (errors.length > 0) {
        throw new AggregateError(errors, "Platform disposal failed");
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
    inspect() {
      return Object.freeze({
        status: Object.freeze({ ...statusStore.get() }),
        plugins: Object.freeze(
          [...records.values()].map((record) =>
            Object.freeze({
              id: record.definition.id,
              status: Object.freeze({ ...record.status }),
              dependencies: Object.freeze(
                record.definition.dependencies.map((dependency) => dependency.id),
              ),
            }),
          ),
        ),
        diagnostics: diagnostics.getAll(),
      });
    },
  };
};
