import { createStore, type WritableStore } from "@ptl/store";

import type { ContributionOwner } from "../ownership/contribution-owner";
import type {
  Diagnostic,
  DiagnosticHandle,
  DiagnosticInput,
  DiagnosticReporter,
  DiagnosticsOptions,
  DiagnosticsService,
  DiagnosticSource,
} from "./diagnostic-types";

interface DiagnosticsRuntime {
  readonly service: DiagnosticsService;
  readonly systemReporter: DiagnosticReporter;
  createOwnedReporter(pluginId: string, owner: ContributionOwner): DiagnosticReporter;
}

/** Creates the central diagnostics store and owned reporters. @internal */
export const createDiagnosticsRuntime = (options: DiagnosticsOptions = {}): DiagnosticsRuntime => {
  const diagnostics = new Map<string, Diagnostic>();
  const store = createStore<readonly Diagnostic[]>(Object.freeze([]), {
    name: "platform.diagnostics",
  });
  const sourceStores = new Map<DiagnosticSource, WritableStore<readonly Diagnostic[]>>();

  const flush = (reported?: Diagnostic): void => {
    const snapshot = Object.freeze([...diagnostics.values()]);
    store.set(snapshot);
    for (const [source, sourceStore] of sourceStores) {
      sourceStore.set(Object.freeze(snapshot.filter((diagnostic) => diagnostic.source === source)));
    }
    if (reported) {
      for (const sink of options.sinks ?? []) {
        try {
          sink(reported);
        } catch {
          // Diagnostic sinks are isolated from platform behavior.
        }
      }
    }
  };

  const remove = (id: string): void => {
    if (!diagnostics.delete(id)) return;
    flush();
  };

  const commit = (input: DiagnosticInput, defaultPluginId?: string): DiagnosticHandle => {
    const diagnostic: Diagnostic = Object.freeze({
      ...input,
      pluginId: input.pluginId ?? defaultPluginId,
      timestamp: Date.now(),
    });
    diagnostics.set(diagnostic.id, diagnostic);
    flush(diagnostic);
    return {
      id: diagnostic.id,
      dispose() {
        if (diagnostic.kind === "active") remove(diagnostic.id);
      },
    };
  };

  const createReporter = (pluginId?: string, owner?: ContributionOwner): DiagnosticReporter =>
    Object.freeze({
      report(input: DiagnosticInput): DiagnosticHandle {
        const handle = commit(input, pluginId);
        if (input.kind === "active") owner?.add(handle);
        return handle;
      },
      replace(id: string, input: Omit<DiagnosticInput, "id">): DiagnosticHandle {
        return this.report({ ...input, id });
      },
      clear(id: string): void {
        remove(id);
      },
    });

  const service: DiagnosticsService = Object.freeze({
    getAll() {
      return store.get();
    },
    select() {
      return store.readonly();
    },
    selectBySource(source: DiagnosticSource) {
      let sourceStore = sourceStores.get(source);
      if (!sourceStore) {
        sourceStore = createStore(
          Object.freeze(store.get().filter((diagnostic) => diagnostic.source === source)),
          { name: `diagnostics:${source}` },
        );
        sourceStores.set(source, sourceStore);
      }
      return sourceStore.readonly();
    },
    clear(predicate?: (diagnostic: Diagnostic) => boolean) {
      if (!predicate) diagnostics.clear();
      else {
        for (const [id, diagnostic] of diagnostics) {
          if (predicate(diagnostic)) diagnostics.delete(id);
        }
      }
      flush();
    },
  });

  return {
    service,
    systemReporter: createReporter(),
    createOwnedReporter(pluginId, owner) {
      return createReporter(pluginId, owner);
    },
  };
};
