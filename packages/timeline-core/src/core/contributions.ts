import { TimelineDefinitionError } from "./errors.ts";
import { isList, isPlainObject, isSameShallow } from "./utils.ts";

/** Options of any timeline, by name. */
export type UntypedOptions = Readonly<Record<string, unknown>>;

/** What one feature contributes to options. */
export interface Contribution {
  /** Name of the feature. */
  readonly feature: string;
  /** The values, by option. */
  readonly values: object;
}

/**
 * Combines an option's value with what a feature contributes to it.
 *
 * @param feature - Name of the contributing feature.
 * @param key - The option.
 * @param current - The option's value so far.
 * @param contributed - The feature's contribution.
 * @returns The combined value.
 * @throws TimelineDefinitionError when the values are neither both lists nor both maps, or the maps
 * share a key.
 */
const combineOption = (
  feature: string,
  key: string,
  current: unknown,
  contributed: unknown,
): unknown => {
  if (isList(contributed)) {
    if (current === undefined) return Object.freeze([...contributed]);
    if (isList(current)) return Object.freeze([...current, ...contributed]);
  }

  if (isPlainObject(contributed) && (current === undefined || isPlainObject(current))) {
    for (const entry of Object.keys(contributed)) {
      if (current !== undefined && Object.hasOwn(current, entry)) {
        throw new TimelineDefinitionError(
          `Feature "${feature}" contributes "${entry}" to option "${key}", which already has it.`,
        );
      }
    }

    return Object.freeze({ ...current, ...contributed });
  }

  throw new TimelineDefinitionError(
    `Feature "${feature}" contributes to option "${key}": only lists and maps can be contributed.`,
  );
};

/**
 * Adds contributions to options, in order.
 *
 * @param options - The options.
 * @param contributions - The contributions.
 * @returns The options with every contribution, frozen.
 * @throws TimelineDefinitionError when a contribution cannot be combined with its option.
 */
const addContributions = (
  options: UntypedOptions,
  contributions: readonly Contribution[],
): UntypedOptions => {
  const combined: Record<string, unknown> = { ...options };

  for (const { feature, values } of contributions) {
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined) combined[key] = combineOption(feature, key, combined[key], value);
    }
  }

  return Object.freeze(combined);
};

/** What contributes to options: any feature. */
export interface Contributor {
  readonly name: string;
  readonly contributions?: object;
  contributeOptions?(options: object): object;
}

/**
 * Adds what features contribute to options.
 *
 * @param features - The features of a timeline, in the order listed.
 * @param options - Options as the application gives them, with the features' defaults.
 * @param previous - The options resolved before: a combined value that holds the same stays the same
 * value, so that what is computed from it is kept.
 * @returns The options with every contribution, frozen.
 * @throws TimelineDefinitionError when a contribution cannot be combined with its option.
 */
export const contributeOptions = (
  features: readonly Contributor[],
  options: UntypedOptions,
  previous?: UntypedOptions,
): UntypedOptions => {
  // The last feature first: a feature then sees what those depending on it, all listed after it,
  // contribute to its own options. Contributions are added in the order features are listed.
  let contributions: readonly Contribution[] = [];

  for (const feature of features.toReversed()) {
    const computed = feature.contributeOptions?.(addContributions(options, contributions));
    const own = [feature.contributions, computed].flatMap((values) =>
      values === undefined ? [] : [{ feature: feature.name, values }],
    );

    contributions = [...own, ...contributions];
  }

  const combined = addContributions(options, contributions);
  if (previous === undefined) return combined;

  return Object.freeze(
    Object.fromEntries(
      Object.entries(combined).map(([key, value]) => [
        key,
        isSameShallow(previous[key], value) ? previous[key] : value,
      ]),
    ),
  );
};
