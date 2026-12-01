import type { ContextExpression } from "../context/context-expression";
import type { ContextReader } from "../context/context-types";
import type { AnyPluginDefinition, DependencyAccessor } from "../plugins/plugin-types";

/** @internal */
export const actionHandler: unique symbol = Symbol("actionHandler");

/** Text rendered directly until localization adapters are introduced. */
export type LocalizedText = string;

/** Identifies the platform surface that initiated an action execution. */
export type ActionInvocationSource =
  | { readonly type: "api" }
  | { readonly type: "menu"; readonly menuItemId: string }
  | { readonly type: "keybinding"; readonly keybindingId: string }
  | { readonly type: "palette" }
  | { readonly type: "toolbar"; readonly itemId: string };

/** Runtime capabilities passed to an action handler. */
export interface ActionHandlerContext<TInput> {
  /** Typed input supplied by the invocation surface. */
  readonly input: TInput;
  /** Signal aborted by the caller or owning plugin disposal. */
  readonly signal: AbortSignal;
  /** Read-only context values and expression evaluation. */
  readonly context: ContextReader;
  /** Runtime accessor restricted to the registering plugin's dependencies. */
  readonly dependencies: DependencyAccessor<readonly AnyPluginDefinition[]>;
  /** Invocation surface metadata. */
  readonly source: ActionInvocationSource;
}

/** Typed action implementation callback. */
export type ActionHandler<TInput, TResult> = (
  context: ActionHandlerContext<TInput>,
) => TResult | Promise<TResult>;

/** Immutable typed executable action token. */
export interface ActionDefinition<TInput, TResult> {
  /** Stable identifier used for registration and diagnostics. */
  readonly id: string;
  /** User-facing action title. */
  readonly title: LocalizedText;
  /** Optional longer description. */
  readonly description?: LocalizedText;
  /** Optional presentation category. */
  readonly category?: LocalizedText;
  /** Optional search keywords. */
  readonly keywords?: readonly string[];
  /** Condition that prevents execution when false. */
  readonly enabled?: ContextExpression;
  /** Condition used by presentation models. */
  readonly visible?: ContextExpression;
  /** Optional toggle-state condition. */
  readonly checked?: ContextExpression;
  /** Phantom input type carried by the token. */
  readonly __input?: TInput;
  /** Phantom result type carried by the token. */
  readonly __result?: TResult;
  /** @internal Handler retained behind a symbol. */
  readonly [actionHandler]: ActionHandler<TInput, TResult>;
}

/** Authoring options accepted by {@link createAction}. */
export interface ActionDefinitionOptions<TInput, TResult> {
  readonly id: string;
  readonly title: LocalizedText;
  readonly description?: LocalizedText;
  readonly category?: LocalizedText;
  readonly keywords?: readonly string[];
  readonly enabled?: ContextExpression;
  readonly visible?: ContextExpression;
  readonly handler: ActionHandler<TInput, TResult>;
}

/** Authoring options accepted by {@link createToggleAction}. */
export interface ToggleActionDefinitionOptions<TInput, TResult> extends ActionDefinitionOptions<
  TInput,
  TResult
> {
  /** Structural expression resolving the checked state. */
  readonly checked: ContextExpression;
}

/** Extracts an action token's input type. */
export type ActionInput<TAction> =
  TAction extends ActionDefinition<infer TInput, unknown> ? TInput : never;

/** Extracts an action token's result type. */
export type ActionResult<TAction> =
  TAction extends ActionDefinition<unknown, infer TResult> ? TResult : never;

/**
 * Creates an immutable typed action definition.
 *
 * @typeParam TInput - Invocation input type. Defaults to `void`.
 * @typeParam TResult - Handler result type.
 * @param options - Static metadata, conditions, and handler.
 * @returns A frozen action token.
 */
export const createAction = <TInput = void, TResult = void>(
  options: ActionDefinitionOptions<TInput, TResult>,
): ActionDefinition<TInput, TResult> => {
  if (options.id.length === 0) {
    throw new TypeError("Action id must not be empty");
  }

  return Object.freeze({
    id: options.id,
    title: options.title,
    description: options.description,
    category: options.category,
    keywords: options.keywords ? Object.freeze([...options.keywords]) : undefined,
    enabled: options.enabled,
    visible: options.visible,
    [actionHandler]: options.handler,
  });
};

/**
 * Creates a normal action with additional reactive checked state.
 *
 * @typeParam TInput - Invocation input type. Defaults to `void`.
 * @typeParam TResult - Handler result type.
 * @param options - Static action metadata and checked expression.
 * @returns A frozen toggle action token.
 */
export const createToggleAction = <TInput = void, TResult = void>(
  options: ToggleActionDefinitionOptions<TInput, TResult>,
): ActionDefinition<TInput, TResult> =>
  Object.freeze({
    ...createAction(options),
    checked: options.checked,
  });
