import { useStore } from "@ptl/store/react";
import { dockPlugin } from "@ptl/dock-core";
import { usePlatform } from "@ptl/platform-react";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "@ptl/ui";

import { ContextualMenubar, type ContextualMenubarDefinition } from "./contextual-menubar";

/** Application menubar backed by resolved platform menu state. */
export const EditorMenubar = ({
  contextual = [],
  onOpenSettings,
}: {
  readonly contextual?: readonly ContextualMenubarDefinition[];
  readonly onOpenSettings: () => void;
}) => {
  const platform = usePlatform();
  const dock = platform.plugins.get(dockPlugin);
  const panels = useStore(platform.menus.select(dock.menus.panels));
  return (
    <div className="flex min-w-0 items-center">
      <Menubar className="h-8 rounded-none border-0 bg-transparent p-0 shadow-none">
        <MenubarMenu>
          <MenubarTrigger className="h-7 px-2 text-xs">View</MenubarTrigger>
          <MenubarContent className="w-max max-w-[calc(100vw-1rem)]">
            <MenubarSub>
              <MenubarSubTrigger>Panels</MenubarSubTrigger>
              <MenubarSubContent className="w-max max-w-[calc(100vw-1rem)]">
                {panels.items.map((item) =>
                  item.type === "separator" || item.type === "submenu" ? null : (
                    <MenubarCheckboxItem
                      key={item.id}
                      className="whitespace-nowrap"
                      checked={item.checked ?? false}
                      disabled={!item.enabled}
                      onClick={() => {
                        void platform.menus.invoke(item.id);
                      }}
                    >
                      {item.title}
                    </MenubarCheckboxItem>
                  ),
                )}
              </MenubarSubContent>
            </MenubarSub>
            <MenubarItem className="whitespace-nowrap" onClick={onOpenSettings}>
              Settings… <MenubarShortcut>⌘,</MenubarShortcut>
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      {contextual.map((definition) => (
        <ContextualMenubar key={definition.id} definition={definition} />
      ))}
    </div>
  );
};
