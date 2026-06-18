import {
  DuplicatePluginIdError,
  MissingPluginDependencyError,
  PluginDependencyCycleError,
} from "./plugin-errors";
import type { AnyPluginDefinition } from "./plugin-types";

/**
 * Validates definitions and returns deterministic activation order.
 *
 * Independent nodes preserve stable input order.
 *
 * @internal
 */
export const buildPluginActivationOrder = (
  definitions: readonly AnyPluginDefinition[],
): readonly AnyPluginDefinition[] => {
  const definitionsById = new Map<string, AnyPluginDefinition>();
  const installed = new Set<AnyPluginDefinition>();
  const inputIndex = new Map<AnyPluginDefinition, number>();

  for (const [index, definition] of definitions.entries()) {
    if (definitionsById.has(definition.id)) {
      throw new DuplicatePluginIdError(definition.id);
    }
    definitionsById.set(definition.id, definition);
    installed.add(definition);
    inputIndex.set(definition, index);
  }

  const visited = new Set<AnyPluginDefinition>();
  const visiting = new Set<AnyPluginDefinition>();
  const path: AnyPluginDefinition[] = [];

  const visit = (definition: AnyPluginDefinition): void => {
    if (visited.has(definition)) return;
    if (visiting.has(definition)) {
      const cycleStart = path.indexOf(definition);
      throw new PluginDependencyCycleError([
        ...path.slice(cycleStart).map((plugin) => plugin.id),
        definition.id,
      ]);
    }

    visiting.add(definition);
    path.push(definition);
    for (const dependency of definition.dependencies) {
      if (!installed.has(dependency)) {
        throw new MissingPluginDependencyError(definition.id, dependency.id, [
          ...path.map((plugin) => plugin.id),
          dependency.id,
        ]);
      }
      visit(dependency);
    }
    path.pop();
    visiting.delete(definition);
    visited.add(definition);
  };

  for (const definition of definitions) visit(definition);

  const dependentDefinitions = new Map<AnyPluginDefinition, AnyPluginDefinition[]>();
  const remainingDependencies = new Map<AnyPluginDefinition, number>();

  for (const definition of definitions) {
    remainingDependencies.set(definition, definition.dependencies.length);
    for (const dependency of definition.dependencies) {
      const dependents = dependentDefinitions.get(dependency) ?? [];
      dependents.push(definition);
      dependentDefinitions.set(dependency, dependents);
    }
  }

  const ready = definitions.filter((definition) => remainingDependencies.get(definition) === 0);
  const order: AnyPluginDefinition[] = [];

  while (ready.length > 0) {
    ready.sort((left, right) => inputIndex.get(left)! - inputIndex.get(right)!);
    const definition = ready.shift()!;
    order.push(definition);

    for (const dependent of dependentDefinitions.get(definition) ?? []) {
      const remaining = remainingDependencies.get(dependent)! - 1;
      remainingDependencies.set(dependent, remaining);
      if (remaining === 0) ready.push(dependent);
    }
  }

  return order;
};
