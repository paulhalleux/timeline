import type { ActionDefinition, LocalizedText } from "../actions/action-definition";
import type { ContextExpression } from "../context/context-expression";
import type { ContextReader } from "../context/context-types";

/** @internal */
export const shortcutScopeMarker: unique symbol = Symbol("shortcutScopeMarker");

/** Global shortcut scope token. */
export interface GlobalShortcutScope {
  readonly type: "global";
  readonly id: "global";
  readonly [shortcutScopeMarker]: true;
}

/** Typed token representing one adapter-mounted element scope. */
export interface ElementShortcutScope {
  readonly type: "element";
  readonly id: string;
  readonly [shortcutScopeMarker]: true;
}

/** Scope supported by core shortcut definitions. */
export type ShortcutScope = GlobalShortcutScope | ElementShortcutScope;

/** Default application-wide shortcut scope. */
export const globalShortcutScope: GlobalShortcutScope = Object.freeze({
  type: "global",
  id: "global",
  [shortcutScopeMarker]: true as const,
});

/** Creates an immutable element shortcut-scope token. */
export const createElementShortcutScope = (id: string): ElementShortcutScope => {
  if (id.length === 0) {
    throw new TypeError("Shortcut scope id must not be empty");
  }
  return Object.freeze({
    type: "element",
    id,
    [shortcutScopeMarker]: true as const,
  });
};

/** Context supplied to shortcut input resolvers at invocation time. */
export interface ShortcutInputResolverContext {
  readonly context: ContextReader;
}

/** Lazily resolves action input for a shortcut invocation. */
export type ShortcutInputResolver<TInput> = (context: ShortcutInputResolverContext) => TInput;

/** Immutable typed shortcut token. */
export interface ShortcutDefinition<TInput = unknown> {
  readonly id: string;
  readonly action: ActionDefinition<TInput, unknown>;
  readonly title: LocalizedText;
  readonly description?: LocalizedText;
  /** TanStack Hotkeys-compatible expression retained unchanged. */
  readonly hotkey: string;
  readonly scope: ShortcutScope;
  readonly when?: ContextExpression;
  readonly input?: TInput | ShortcutInputResolver<TInput>;
  readonly preventDefault: boolean;
  readonly stopPropagation: boolean;
  readonly enabled: boolean;
}

/** Options accepted by {@link createShortcut}. */
export interface ShortcutDefinitionOptions<TInput> {
  readonly id: string;
  readonly action: ActionDefinition<TInput, unknown>;
  readonly title?: LocalizedText;
  readonly description?: LocalizedText;
  readonly hotkey: string;
  readonly scope?: ShortcutScope;
  readonly when?: ContextExpression;
  readonly input?: TInput | ShortcutInputResolver<TInput>;
  readonly preventDefault?: boolean;
  readonly stopPropagation?: boolean;
  readonly enabled?: boolean;
}

/** Creates an immutable typed shortcut definition. */
export const createShortcut = <TInput>(
  options: ShortcutDefinitionOptions<TInput>,
): ShortcutDefinition<TInput> => {
  if (options.id.length === 0) {
    throw new TypeError("Shortcut id must not be empty");
  }
  if (options.hotkey.length === 0) {
    throw new TypeError("Shortcut hotkey must not be empty");
  }
  return Object.freeze({
    id: options.id,
    action: options.action,
    title: options.title ?? options.action.title,
    description: options.description ?? options.action.description,
    hotkey: options.hotkey,
    scope: options.scope ?? globalShortcutScope,
    when: options.when,
    input: options.input,
    preventDefault: options.preventDefault ?? false,
    stopPropagation: options.stopPropagation ?? false,
    enabled: options.enabled ?? true,
  });
};
