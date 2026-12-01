import type { ContentChange } from "./content.ts";
import { DATA_CODES } from "./diagnostics.ts";
import { TimelineDataError, TimelineDefinitionError, TimelineUsageError } from "./errors.ts";
import type { AnyTimelineFeature, FeatureStateDefinition } from "./features.ts";
import { validateWith } from "./schema.ts";
import type { ContentReader } from "./timeline-types.ts";

/** State of any features, by key. */
export type UntypedState = Readonly<Record<string, unknown>>;

/** How each key of a timeline's state behaves. */
export interface StateRules {
  /** Every key, with how it behaves. */
  readonly definitions: ReadonlyMap<string, FeatureStateDefinition<unknown>>;
  /** Gives how a key behaves, or throws when no feature keeps it. */
  readonly get: (key: string) => FeatureStateDefinition<unknown>;
  /** Throws when a value of a key is refused. */
  readonly check: (key: string, value: unknown) => void;
  /** Tells whether two values of a key are the same. */
  readonly isSame: (key: string, left: unknown, right: unknown) => boolean;
  /** Keeps a state in step with a change of content. */
  readonly reconcile: (state: UntypedState, change: ContentChange) => UntypedState;
  /** Builds the state a timeline starts with. */
  readonly createInitial: (
    reader: ContentReader,
    options: object,
    given: UntypedState,
  ) => UntypedState;
}

/**
 * Collects the state features keep.
 *
 * @param features - The features.
 * @returns How each key behaves.
 * @throws TimelineDefinitionError when two features keep state under the same key.
 */
export const collectStateRules = (features: readonly AnyTimelineFeature[]): StateRules => {
  const definitions = new Map<string, FeatureStateDefinition<unknown>>();
  const owners = new Map<string, string>();

  for (const feature of features) {
    for (const [key, definition] of Object.entries(feature.state ?? {})) {
      const owner = owners.get(key);
      if (owner !== undefined) {
        throw new TimelineDefinitionError(
          `Features "${owner}" and "${feature.name}" both keep state under "${key}".`,
        );
      }

      owners.set(key, feature.name);
      definitions.set(key, definition);
    }
  }

  const get = (key: string): FeatureStateDefinition<unknown> => {
    const definition = definitions.get(key);
    if (definition === undefined) {
      throw new TimelineUsageError(`No feature of the timeline keeps state "${key}".`);
    }

    return definition;
  };

  const check = (key: string, value: unknown): void => {
    const definition = get(key);
    const issues = [...validateWith(definition.schema, value)];
    // What a schema refuses is not given to a check, which takes a value of the right type.
    const problem = issues.length === 0 ? definition.check?.(value) : undefined;
    if (problem !== undefined) issues.push(problem);
    if (issues.length === 0) return;

    throw new TimelineDataError([
      {
        code: DATA_CODES.INVALID_STATE,
        message: `State "${key}" is invalid: ${issues.join("; ")}`,
        severity: "error",
      },
    ]);
  };

  return {
    definitions,
    get,
    check,
    isSame: (key, left, right) => {
      const definition = get(key);

      return Object.is(left, right) || (definition.isEqual?.(left, right) ?? false);
    },
    reconcile: (state, change) => {
      let next = state;

      for (const [key, definition] of definitions) {
        if (definition.reconcile === undefined) continue;

        const value = definition.reconcile(next[key], change);
        if (Object.is(value, next[key])) continue;

        check(key, value);
        next = { ...next, [key]: value };
      }

      return next;
    },
    createInitial: (reader, options, given) => {
      for (const key of Object.keys(given)) {
        if (!definitions.has(key)) {
          throw new TimelineDefinitionError(
            `State "${key}" belongs to no feature of the timeline.`,
          );
        }
      }

      const state: Record<string, unknown> = {};
      for (const [key, definition] of definitions) {
        state[key] = given[key] === undefined ? definition.initial(reader, options) : given[key];
        check(key, state[key]);
      }

      return Object.freeze(state);
    },
  };
};

/**
 * @param key - Key of a feature's state.
 * @returns Name of the option called with its changes.
 */
export const getChangeHandlerName = (key: string): string =>
  `on${key.charAt(0).toUpperCase()}${key.slice(1)}Change`;
