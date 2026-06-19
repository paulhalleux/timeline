import type { ReadonlyStore } from "@ptl/store";

import type { ActionDefinition } from "../actions/action-definition";
import type { MenuDefinition, MenuItemDefinition } from "./menu-definition";

/** Resolved action item consumed directly by UI adapters. */
export interface ResolvedActionMenuItem {
  readonly type: "action" | "toggle";
  readonly id: string;
  readonly title: string;
  readonly enabled: boolean;
  readonly visible: true;
  readonly checked?: boolean;
  readonly shortcut?: string;
  readonly action: ActionDefinition<any, any>;
}

/** Resolved nested submenu item. */
export interface ResolvedSubmenuMenuItem {
  readonly type: "submenu";
  readonly id: string;
  readonly title: string;
  readonly visible: true;
  readonly items: readonly ResolvedMenuItem[];
}

/** Normalized separator inserted between visible groups. */
export interface ResolvedSeparatorMenuItem {
  readonly type: "separator";
}

/** Any resolved item consumed by a renderer. */
export type ResolvedMenuItem =
  | ResolvedActionMenuItem
  | ResolvedSubmenuMenuItem
  | ResolvedSeparatorMenuItem;

/** Immutable display-ready menu model. */
export interface ResolvedMenuModel {
  readonly id: string;
  readonly title: string;
  readonly items: readonly ResolvedMenuItem[];
}

/** Public menu observation and invocation capability. */
export interface MenuService {
  /** Returns the stable resolved model store for a registered menu. */
  select(menu: MenuDefinition): ReadonlyStore<ResolvedMenuModel>;
  /** Invokes an action or toggle item by its typed contribution identifier. */
  invoke(itemId: string): Promise<unknown>;
}

/** Setup-scoped menu contribution capability. */
export interface OwnedMenuService extends MenuService {
  /** Registers a menu definition owned by the current plugin. */
  register(menu: MenuDefinition): MenuDefinition;

  /** Adds and automatically owns a menu-item contribution. */
  contribute<TItem extends MenuItemDefinition>(item: TItem): TItem;
}
