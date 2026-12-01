import type { ActionDefinition, LocalizedText } from "../actions/action-definition";
import type { ContextExpression } from "../context/context-expression";
import type { ContextReader } from "../context/context-types";
import { createExtensionPoint, type ExtensionPoint } from "../extensions/extension-point";

/** @internal */
export const menuMarker: unique symbol = Symbol("menuMarker");

/** Immutable framework-neutral menu token. */
export interface MenuDefinition {
  /** Stable menu identifier. */
  readonly id: string;
  /** User-facing title. */
  readonly title: LocalizedText;
  /** Optional ordering among menu roots. */
  readonly order?: number;
  /** Explicit group order before unspecified groups. */
  readonly groupOrder: readonly string[];
  /** Whether this menu is intended as a top-level root. */
  readonly root: boolean;
  /** Typed target for dynamic and derived item contributions. */
  readonly items: ExtensionPoint<MenuItemDefinition>;
  /** @internal Runtime token marker. */
  readonly [menuMarker]: true;
}

/** Options shared by menu and root-menu factories. */
export interface MenuDefinitionOptions {
  readonly id: string;
  readonly title: LocalizedText;
  readonly order?: number;
  readonly groupOrder?: readonly string[];
}

/** Context supplied to action input resolvers at invocation time. */
export interface MenuInputResolverContext {
  readonly context: ContextReader;
}

/** Lazily resolves action input when a menu item is invoked. */
export type MenuInputResolver<TInput> = (context: MenuInputResolverContext) => TInput;

/** Metadata shared by all contributed menu items. */
export interface MenuItemMetadata {
  readonly id: string;
  readonly menu: MenuDefinition;
  readonly title?: LocalizedText;
  readonly when?: ContextExpression;
  readonly group?: string;
  readonly order?: number;
}

/** Typed action-backed menu item. */
export interface ActionMenuItemDefinition<TInput = unknown> extends MenuItemMetadata {
  readonly type: "action";
  readonly action: ActionDefinition<TInput, unknown>;
  readonly input?: TInput | MenuInputResolver<TInput>;
}

/** Action-backed item rendered with checked state. */
export interface ToggleMenuItemDefinition<TInput = unknown> extends MenuItemMetadata {
  readonly type: "toggle";
  readonly action: ActionDefinition<TInput, unknown>;
  readonly input?: TInput | MenuInputResolver<TInput>;
  readonly checked?: ContextExpression;
}

/** Mounts a reusable submenu definition in one parent menu. */
export interface SubmenuMenuItemDefinition extends MenuItemMetadata {
  readonly type: "submenu";
  readonly submenu: MenuDefinition;
}

/** Unusual explicit separator contribution. */
export interface ExplicitSeparatorMenuItemDefinition extends Omit<MenuItemMetadata, "title"> {
  readonly type: "separator";
}

/** Any framework-neutral menu item contribution. */
export type MenuItemDefinition =
  | ActionMenuItemDefinition<any>
  | ToggleMenuItemDefinition<any>
  | SubmenuMenuItemDefinition
  | ExplicitSeparatorMenuItemDefinition;

const createMenuDefinition = (options: MenuDefinitionOptions, root: boolean): MenuDefinition => {
  if (options.id.length === 0) throw new TypeError("Menu id must not be empty");
  const items = createExtensionPoint<MenuItemDefinition>({
    id: `${options.id}.items`,
    key: (item) => item.id,
    duplicates: "error",
  });
  return Object.freeze({
    id: options.id,
    title: options.title,
    order: options.order,
    groupOrder: Object.freeze([...(options.groupOrder ?? [])]),
    root,
    items,
    [menuMarker]: true as const,
  });
};

/** Creates an immutable reusable menu token. */
export const createMenu = (options: MenuDefinitionOptions): MenuDefinition =>
  createMenuDefinition(options, false);

/** Creates an immutable top-level menu token. */
export const createMenuRoot = (options: MenuDefinitionOptions): MenuDefinition =>
  createMenuDefinition(options, true);

/** Creates an immutable typed action menu item. */
export const createActionMenuItem = <TInput>(
  options: Omit<ActionMenuItemDefinition<TInput>, "type">,
): ActionMenuItemDefinition<TInput> => Object.freeze({ ...options, type: "action" as const });

/** Creates an immutable typed toggle menu item. */
export const createToggleMenuItem = <TInput>(
  options: Omit<ToggleMenuItemDefinition<TInput>, "type">,
): ToggleMenuItemDefinition<TInput> => Object.freeze({ ...options, type: "toggle" as const });

/** Creates an immutable submenu mounting item. */
export const createSubmenuMenuItem = (
  options: Omit<SubmenuMenuItemDefinition, "type">,
): SubmenuMenuItemDefinition => Object.freeze({ ...options, type: "submenu" as const });

/** Creates an immutable explicit separator item. */
export const createMenuSeparator = (
  options: Omit<ExplicitSeparatorMenuItemDefinition, "type">,
): ExplicitSeparatorMenuItemDefinition => Object.freeze({ ...options, type: "separator" as const });

/** @internal */
export const isMenuDefinition = (value: unknown): value is MenuDefinition =>
  typeof value === "object" && value !== null && menuMarker in value;
