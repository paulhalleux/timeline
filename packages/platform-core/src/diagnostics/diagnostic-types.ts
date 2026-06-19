import type { Disposable, ReadonlyStore } from "@ptl/store";

export type DiagnosticSeverity = "info" | "warning" | "error";
export type DiagnosticSource =
  | "platform"
  | "plugins"
  | "extensions"
  | "actions"
  | "context"
  | "menus"
  | "keymap"
  | "settings"
  | "persistence";
export type DiagnosticKind = "active" | "event";

/** Structured machine- and human-readable platform diagnostic. */
export interface Diagnostic<TDetails = unknown> {
  readonly id: string;
  readonly code: string;
  readonly severity: DiagnosticSeverity;
  readonly source: DiagnosticSource;
  readonly kind: DiagnosticKind;
  readonly message: string;
  readonly pluginId?: string;
  readonly details?: TDetails;
  readonly timestamp: number;
}

/** Diagnostic fields supplied by reporters. */
export type DiagnosticInput<TDetails = unknown> = Omit<Diagnostic<TDetails>, "timestamp">;

/** Owned active-diagnostic handle. Event disposal has no effect. */
export interface DiagnosticHandle extends Disposable {
  readonly id: string;
}

/** Read-only diagnostics and filtering capability. */
export interface DiagnosticsService {
  getAll(): readonly Diagnostic[];
  select(): ReadonlyStore<readonly Diagnostic[]>;
  selectBySource(source: DiagnosticSource): ReadonlyStore<readonly Diagnostic[]>;
  clear(predicate?: (diagnostic: Diagnostic) => boolean): void;
}

/** Setup-scoped owned diagnostic reporting capability. */
export interface DiagnosticReporter {
  report(input: DiagnosticInput): DiagnosticHandle;
  replace(id: string, input: Omit<DiagnosticInput, "id">): DiagnosticHandle;
  clear(id: string): void;
}

/** Configures diagnostic sinks called after committed updates. */
export interface DiagnosticsOptions {
  readonly sinks?: readonly ((diagnostic: Diagnostic) => void)[];
}
