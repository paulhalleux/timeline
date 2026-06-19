import type { MenuDefinition, ResolvedMenuItem } from "@ptl/platform-core";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@ptl/ui";

const MenuItems = ({ items }: { readonly items: readonly ResolvedMenuItem[] }) => {
  const platform = usePlatform();

  return items.map((item, index) => {
    if (item.type === "separator") {
      return <MenubarSeparator key={`separator:${index}`} />;
    }
    if (item.type === "submenu") {
      return (
        <MenubarSub key={item.id}>
          <MenubarSubTrigger>{item.title}</MenubarSubTrigger>
          <MenubarSubContent className="w-max max-w-[calc(100vw-1rem)]">
            <MenuItems items={item.items} />
          </MenubarSubContent>
        </MenubarSub>
      );
    }
    const Item = item.type === "toggle" ? MenubarCheckboxItem : MenubarItem;
    return (
      <Item
        key={item.id}
        className="whitespace-nowrap"
        disabled={!item.enabled}
        {...(item.type === "toggle" ? { checked: item.checked ?? false } : {})}
        onClick={() => {
          void platform.menus.invoke(item.id);
        }}
      >
        {item.title}
        {item.shortcut ? <MenubarShortcut>{item.shortcut}</MenubarShortcut> : null}
      </Item>
    );
  });
};

const ContextualMenu = ({ menu }: { readonly menu: MenuDefinition }) => {
  const platform = usePlatform();
  const model = useStore(platform.menus.select(menu));

  return (
    <MenubarMenu>
      <MenubarTrigger className="h-7 px-2 text-xs">{model.title}</MenubarTrigger>
      <MenubarContent className="w-max max-w-[calc(100vw-1rem)]">
        <MenuItems items={model.items} />
      </MenubarContent>
    </MenubarMenu>
  );
};

/** One optional menubar mounted while its owning editor context is active. */
export interface ContextualMenubarDefinition {
  readonly id: string;
  readonly menus: readonly MenuDefinition[];
}

/** Renders a context-owned group of platform menu roots. */
export const ContextualMenubar = ({
  definition,
}: {
  readonly definition: ContextualMenubarDefinition;
}) => (
  <Menubar
    data-contextual-menubar={definition.id}
    className="h-8 rounded-none border-0 border-l bg-transparent p-0 pl-1 shadow-none"
  >
    {definition.menus.map((menu) => (
      <ContextualMenu key={menu.id} menu={menu} />
    ))}
  </Menubar>
);
