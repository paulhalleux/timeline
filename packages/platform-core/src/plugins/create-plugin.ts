import {
  pluginSetup,
  type AnyPluginDefinition,
  type PluginDefinition,
  type PluginDefinitionInput,
} from "./plugin-types";

/**
 * Creates an immutable typed plugin definition token.
 *
 * @param definition - Static metadata and activation callback.
 * @returns A frozen plugin token carrying the inferred public API type.
 */
export const createPlugin = <
  const TId extends string,
  const TDependencies extends readonly AnyPluginDefinition[] = readonly [],
  TPublic = unknown,
>(
  definition: PluginDefinitionInput<TId, TPublic, TDependencies>,
): PluginDefinition<TId, TPublic, TDependencies> => {
  if (definition.id.length === 0) {
    throw new TypeError("Plugin id must not be empty");
  }

  return Object.freeze({
    id: definition.id,
    dependencies: Object.freeze([...(definition.dependencies ?? [])]) as unknown as TDependencies,
    [pluginSetup]: definition.setup,
  });
};
