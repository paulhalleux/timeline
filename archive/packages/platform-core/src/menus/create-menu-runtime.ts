import { createStore, type WritableStore } from "@ptl/store";

import type { ActionService } from "../actions/action-types";
import { UnknownActionError } from "../actions/action-errors";
import type { ContextReader } from "../context/context-types";
import type { ExtensionService } from "../extensions/extension-types";
import type { KeymapService } from "../keymap/keymap-types";
import type { ContributionOwner } from "../ownership/contribution-owner";
import {
  isMenuDefinition,
  type ActionMenuItemDefinition,
  type MenuDefinition,
  type MenuItemDefinition,
  type ToggleMenuItemDefinition,
} from "./menu-definition";
import {
  DuplicateMenuIdError,
  DuplicateMenuItemIdError,
  MenuItemNotInvokableError,
  UnknownMenuError,
} from "./menu-errors";
import type {
  MenuService,
  OwnedMenuService,
  ResolvedActionMenuItem,
  ResolvedMenuItem,
  ResolvedMenuModel,
} from "./menu-types";

interface MenuRecord {
  readonly menu: MenuDefinition;
  readonly ownerId: string;
  readonly store: WritableStore<ResolvedMenuModel>;
  itemSubscription: { dispose(): void };
  dynamicSubscriptions: { dispose(): void }[];
}

interface MenuItemRecord {
  readonly item: MenuItemDefinition;
  readonly ownerId: string;
  readonly insertionOrder: number;
  readonly subscriptions: { dispose(): void }[];
  disposed: boolean;
}

interface MenuRuntime {
  readonly service: MenuService;
  createOwnedService(ownerId: string, owner: ContributionOwner): OwnedMenuService;
  registerExposedMenus(ownerId: string, owner: ContributionOwner, exposed: unknown): void;
}

const sameResolvedMenu = (left: ResolvedMenuModel, right: ResolvedMenuModel): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

/**
 * Creates the per-platform menu definition, contribution, and resolution
 * runtime.
 *
 * @param actions - Typed action state and execution capability.
 * @param context - Read-only context used by item conditions and input resolvers.
 * @returns Public menu observation and setup-owned contribution capabilities.
 * @internal
 */
export const createMenuRuntime = (
  actions: ActionService,
  context: ContextReader,
  extensions: ExtensionService,
  keymap: KeymapService,
): MenuRuntime => {
  const menus = new Map<object, MenuRecord>();
  const menusById = new Map<string, MenuRecord>();
  const items = new Map<string, MenuItemRecord>();
  let insertionOrder = 0;
  let batchDepth = 0;
  let dirty = false;

  const requireMenu = (menu: MenuDefinition): MenuRecord => {
    const record = menus.get(menu);
    if (!record) throw new UnknownMenuError(menu.id);
    return record;
  };

  const isItemVisible = (item: MenuItemDefinition): boolean =>
    item.when ? context.evaluate(item.when) : true;

  const resolveActionItem = (
    item: ActionMenuItemDefinition<any> | ToggleMenuItemDefinition<any>,
  ): ResolvedActionMenuItem | undefined => {
    if (!isItemVisible(item)) return undefined;
    try {
      const state = actions.getState(item.action).get();
      if (!state.visible) return undefined;
      return Object.freeze({
        type: item.type,
        id: item.id,
        title: item.title ?? item.action.title,
        enabled: state.enabled,
        visible: true as const,
        checked:
          item.type === "toggle"
            ? item.checked
              ? context.evaluate(item.checked)
              : state.checked
            : undefined,
        shortcut: keymap.getPrimaryShortcut(item.action)?.displayLabel,
        action: item.action,
      });
    } catch (error) {
      if (error instanceof UnknownActionError) return undefined;
      throw error;
    }
  };

  const normalizeSeparators = (input: readonly ResolvedMenuItem[]): readonly ResolvedMenuItem[] => {
    const normalized: ResolvedMenuItem[] = [];
    for (const item of input) {
      if (
        item.type === "separator" &&
        (normalized.length === 0 || normalized.at(-1)?.type === "separator")
      ) {
        continue;
      }
      normalized.push(item);
    }
    if (normalized.at(-1)?.type === "separator") normalized.pop();
    return Object.freeze(normalized);
  };

  const resolveMenu = (
    menu: MenuDefinition,
    resolving: ReadonlySet<MenuDefinition> = new Set(),
  ): ResolvedMenuModel => {
    requireMenu(menu);
    if (resolving.has(menu)) {
      return Object.freeze({ id: menu.id, title: menu.title, items: [] });
    }
    const nextResolving = new Set(resolving);
    nextResolving.add(menu);

    const records = [...items.values()].filter(
      (record) => !record.disposed && record.item.menu === menu && isItemVisible(record.item),
    );
    for (const [index, item] of extensions.getAll(menu.items).entries()) {
      if (item.menu !== menu || !isItemVisible(item)) continue;
      records.push({
        item,
        ownerId: "extension",
        insertionOrder: Number.MAX_SAFE_INTEGER / 2 + index,
        subscriptions: [],
        disposed: false,
      });
    }
    const groupIndex = new Map(menu.groupOrder.map((group, index) => [group, index]));
    const firstInsertionByGroup = new Map<string, number>();
    for (const record of records) {
      const group = record.item.group ?? "";
      if (!firstInsertionByGroup.has(group)) {
        firstInsertionByGroup.set(group, record.insertionOrder);
      }
    }
    records.sort((left, right) => {
      const leftGroup = left.item.group ?? "";
      const rightGroup = right.item.group ?? "";
      const groupDifference =
        (groupIndex.get(leftGroup) ?? Number.MAX_SAFE_INTEGER) -
        (groupIndex.get(rightGroup) ?? Number.MAX_SAFE_INTEGER);
      if (groupDifference !== 0) return groupDifference;
      if (leftGroup !== rightGroup) {
        return firstInsertionByGroup.get(leftGroup)! - firstInsertionByGroup.get(rightGroup)!;
      }
      return (
        (left.item.order ?? 0) - (right.item.order ?? 0) ||
        left.insertionOrder - right.insertionOrder
      );
    });

    const resolved: ResolvedMenuItem[] = [];
    let previousGroup: string | undefined;

    for (const record of records) {
      const { item } = record;
      let next: ResolvedMenuItem | undefined;

      if (item.type === "action" || item.type === "toggle") {
        next = resolveActionItem(item);
      } else if (item.type === "submenu") {
        if (!menus.has(item.submenu)) continue;
        const submenu = resolveMenu(item.submenu, nextResolving);
        if (submenu.items.length === 0) continue;
        next = Object.freeze({
          type: "submenu",
          id: item.id,
          title: item.title ?? item.submenu.title,
          visible: true as const,
          items: submenu.items,
        });
      } else {
        next = Object.freeze({ type: "separator" as const });
      }

      if (!next) continue;
      const group = item.group ?? "";
      if (
        resolved.length > 0 &&
        previousGroup !== undefined &&
        group !== previousGroup &&
        next.type !== "separator" &&
        resolved.at(-1)?.type !== "separator"
      ) {
        resolved.push(Object.freeze({ type: "separator" as const }));
      }
      resolved.push(next);
      previousGroup = group;
    }

    return Object.freeze({
      id: menu.id,
      title: menu.title,
      items: normalizeSeparators(resolved),
    });
  };

  const flush = (): void => {
    dirty = false;
    for (const record of menus.values()) {
      record.store.set(resolveMenu(record.menu));
    }
  };

  const markDirty = (): void => {
    if (batchDepth > 0) {
      dirty = true;
      return;
    }
    flush();
  };

  const batch = <TResult>(callback: () => TResult): TResult => {
    batchDepth += 1;
    try {
      return callback();
    } finally {
      batchDepth -= 1;
      if (batchDepth === 0 && dirty) flush();
    }
  };

  const removeItem = (record: MenuItemRecord): void => {
    if (record.disposed) return;
    record.disposed = true;
    items.delete(record.item.id);
    for (const subscription of record.subscriptions) subscription.dispose();
    markDirty();
  };

  const createItemSubscriptions = (item: MenuItemDefinition): { dispose(): void }[] => {
    const subscriptions: { dispose(): void }[] = [];
    if (item.when) {
      subscriptions.push(context.select(item.when).subscribeNotify(markDirty));
    }
    if (item.type === "action" || item.type === "toggle") {
      try {
        subscriptions.push(actions.getState(item.action).subscribeNotify(markDirty));
      } catch (error) {
        if (!(error instanceof UnknownActionError)) throw error;
      }
      if (item.type === "toggle" && item.checked) {
        subscriptions.push(context.select(item.checked).subscribeNotify(markDirty));
      }
      subscriptions.push(keymap.shortcuts.subscribeNotify(markDirty));
    }
    return subscriptions;
  };

  const contribute = <TItem extends MenuItemDefinition>(ownerId: string, item: TItem): TItem => {
    requireMenu(item.menu);
    const existing = items.get(item.id);
    if (existing) {
      throw new DuplicateMenuItemIdError(item.id, existing.ownerId, ownerId);
    }

    const record: MenuItemRecord = {
      item,
      ownerId,
      insertionOrder: insertionOrder++,
      subscriptions: createItemSubscriptions(item),
      disposed: false,
    };
    items.set(item.id, record);
    markDirty();
    return item;
  };

  const unregisterMenu = (menu: MenuDefinition): void => {
    const record = menus.get(menu);
    if (!record) return;
    batch(() => {
      menus.delete(menu);
      menusById.delete(menu.id);
      record.itemSubscription.dispose();
      for (const subscription of record.dynamicSubscriptions) {
        subscription.dispose();
      }
      record.store.dispose();
      for (const item of items.values()) {
        if (
          item.item.menu === menu ||
          (item.item.type === "submenu" && item.item.submenu === menu)
        ) {
          removeItem(item);
        }
      }
      markDirty();
    });
  };

  const registerMenu = (ownerId: string, owner: ContributionOwner, menu: MenuDefinition): void => {
    if (menus.has(menu)) return;
    const existing = menusById.get(menu.id);
    if (existing) {
      throw new DuplicateMenuIdError(menu.id, existing.ownerId, ownerId);
    }
    const initial = Object.freeze({
      id: menu.id,
      title: menu.title,
      items: Object.freeze([]) as readonly ResolvedMenuItem[],
    });
    const record: MenuRecord = {
      menu,
      ownerId,
      itemSubscription: { dispose() {} },
      dynamicSubscriptions: [],
      store: createStore(initial, {
        equality: sameResolvedMenu,
        name: `menu:${menu.id}`,
      }),
    };
    const refreshDynamicSubscriptions = (): void => {
      for (const subscription of record.dynamicSubscriptions) {
        subscription.dispose();
      }
      record.dynamicSubscriptions = extensions.getAll(menu.items).flatMap(createItemSubscriptions);
      markDirty();
    };
    record.itemSubscription = extensions
      .select(menu.items)
      .subscribeNotify(refreshDynamicSubscriptions);
    menus.set(menu, record);
    menusById.set(menu.id, record);
    refreshDynamicSubscriptions();
    owner.add(() => unregisterMenu(menu));
    markDirty();
  };

  const registerExposedMenus = (
    ownerId: string,
    owner: ContributionOwner,
    exposed: unknown,
  ): void => {
    const visited = new WeakSet<object>();
    const visit = (value: unknown): void => {
      if (typeof value !== "object" || value === null) return;
      if (visited.has(value)) return;
      visited.add(value);
      if (isMenuDefinition(value)) {
        registerMenu(ownerId, owner, value);
        return;
      }
      for (const nested of Object.values(value)) visit(nested);
    };
    visit(exposed);
  };

  const service: MenuService = Object.freeze({
    select(menu: MenuDefinition) {
      return requireMenu(menu).store.readonly();
    },

    async invoke(itemId: string): Promise<unknown> {
      const record = items.get(itemId);
      const dynamicItem = [...menus.values()]
        .flatMap((menu) => extensions.getAll(menu.menu.items))
        .find((item) => item.id === itemId);
      const resolvedItem = record?.item ?? dynamicItem;
      if (
        !resolvedItem ||
        record?.disposed ||
        (resolvedItem.type !== "action" && resolvedItem.type !== "toggle")
      ) {
        throw new MenuItemNotInvokableError(itemId);
      }
      const item = resolvedItem;
      const input = typeof item.input === "function" ? item.input({ context }) : item.input;
      if (input === undefined) {
        return actions.execute(item.action as never, {
          source: { type: "menu", menuItemId: item.id },
        });
      }
      return actions.execute(item.action as never, input as never, {
        source: { type: "menu", menuItemId: item.id },
      });
    },
  });

  return {
    service,
    createOwnedService(ownerId, owner): OwnedMenuService {
      const owned = new Set<MenuItemRecord>();
      owner.add(() => {
        batch(() => {
          for (const record of owned) removeItem(record);
          owned.clear();
        });
      });
      return Object.freeze({
        select: service.select,
        invoke: service.invoke,

        register(menu: MenuDefinition): MenuDefinition {
          registerMenu(ownerId, owner, menu);
          return menu;
        },

        contribute<TItem extends MenuItemDefinition>(item: TItem): TItem {
          const result = contribute(ownerId, item);
          owned.add(items.get(item.id)!);
          return result;
        },
      });
    },
    registerExposedMenus,
  };
};
