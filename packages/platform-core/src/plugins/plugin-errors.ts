import type { PluginRuntimeStatus } from "./plugin-types";

/** Indicates that two installed definitions use the same plugin identifier. */
export class DuplicatePluginIdError extends Error {
  /** The duplicated identifier. */
  readonly pluginId: string;

  /** Creates a duplicate plugin diagnostic. */
  constructor(pluginId: string) {
    super(`Duplicate plugin id "${pluginId}"`);
    this.name = "DuplicatePluginIdError";
    this.pluginId = pluginId;
  }
}

/** Indicates that a required direct dependency is not installed. */
export class MissingPluginDependencyError extends Error {
  /** Plugin whose dependency chain is incomplete. */
  readonly pluginId: string;
  /** First missing dependency in the chain. */
  readonly dependencyId: string;
  /** Dependency path from an installed root to the missing definition. */
  readonly path: readonly string[];

  /** Creates a missing dependency diagnostic. */
  constructor(pluginId: string, dependencyId: string, path: readonly string[]) {
    super(
      `Plugin "${pluginId}" requires missing dependency "${dependencyId}" (${path.join(" -> ")})`,
    );
    this.name = "MissingPluginDependencyError";
    this.pluginId = pluginId;
    this.dependencyId = dependencyId;
    this.path = path;
  }
}

/** Indicates that the plugin dependency graph contains a cycle. */
export class PluginDependencyCycleError extends Error {
  /** Closed dependency path, with the first plugin repeated at the end. */
  readonly path: readonly string[];

  /** Creates a dependency-cycle diagnostic. */
  constructor(path: readonly string[]) {
    super(`Plugin dependency cycle: ${path.join(" -> ")}`);
    this.name = "PluginDependencyCycleError";
    this.path = path;
  }
}

/** Indicates that a plugin API was requested outside its active window. */
export class PluginNotActiveError extends Error {
  /** Identifier of the requested plugin. */
  readonly pluginId: string;
  /** Last known runtime status, when the plugin is installed. */
  readonly status?: PluginRuntimeStatus;

  /** Creates an unavailable plugin API diagnostic. */
  constructor(pluginId: string, status?: PluginRuntimeStatus) {
    super(`Plugin "${pluginId}" is not active`);
    this.name = "PluginNotActiveError";
    this.pluginId = pluginId;
    this.status = status;
  }
}

/** Indicates that plugin setup failed and owner rollback also ran. */
export class PluginSetupError extends Error {
  /** Identifier of the plugin whose setup failed. */
  readonly pluginId: string;
  /** Original setup failure. */
  override readonly cause: unknown;
  /** Failures raised while rolling back owner-managed resources. */
  readonly cleanupErrors: readonly unknown[];

  /** Creates a setup failure preserving both activation and cleanup errors. */
  constructor(pluginId: string, cause: unknown, cleanupErrors: readonly unknown[] = []) {
    super(`Plugin "${pluginId}" failed during setup`, { cause });
    this.name = "PluginSetupError";
    this.pluginId = pluginId;
    this.cause = cause;
    this.cleanupErrors = cleanupErrors;
  }
}

/** Indicates that one or more plugins failed or were blocked during startup. */
export class PlatformStartupError extends Error {
  /** Immutable startup status snapshots keyed by plugin identifier. */
  readonly failures: ReadonlyMap<string, PluginRuntimeStatus>;

  /** Creates an aggregate startup diagnostic. */
  constructor(failures: ReadonlyMap<string, PluginRuntimeStatus>) {
    super(`Platform startup failed for plugins: ${[...failures.keys()].join(", ")}`);
    this.name = "PlatformStartupError";
    this.failures = failures;
  }
}
