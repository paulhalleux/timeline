import { useStore } from "@ptl/store/react";
import { dockPlugin } from "@ptl/dock-core";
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

/** Application menubar backed by resolved platform menu state. */
export const EditorMenubar = ({ onOpenSettings }: { readonly onOpenSettings: () => void }) => {
  const platform = usePlatform();
  const dock = platform.plugins.get(dockPlugin);
  const panels = useStore(platform.menus.select(dock.menus.panels));
  return (
    <Menubar className="h-8 rounded-none border-0 bg-transparent p-0 shadow-none">
      <MenubarMenu>
        <MenubarTrigger className="h-7 px-2 text-xs">File</MenubarTrigger>
        <MenubarContent className="w-max max-w-[calc(100vw-1rem)]">
          <MenubarItem className="whitespace-nowrap">
            New project <MenubarShortcut>⌘N</MenubarShortcut>
          </MenubarItem>
          <MenubarItem className="whitespace-nowrap">
            Open… <MenubarShortcut>⌘O</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem className="whitespace-nowrap">
            Save <MenubarShortcut>⌘S</MenubarShortcut>
          </MenubarItem>
          <MenubarItem className="whitespace-nowrap">
            Export… <MenubarShortcut>⇧⌘E</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger className="h-7 px-2 text-xs">Edit</MenubarTrigger>
        <MenubarContent className="w-max max-w-[calc(100vw-1rem)]">
          <MenubarItem className="whitespace-nowrap">
            Undo <MenubarShortcut>⌘Z</MenubarShortcut>
          </MenubarItem>
          <MenubarItem className="whitespace-nowrap">
            Redo <MenubarShortcut>⇧⌘Z</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarItem className="whitespace-nowrap">
            Split at playhead <MenubarShortcut>⌘K</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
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
          <MenubarSeparator />
          <MenubarItem className="whitespace-nowrap" onClick={onOpenSettings}>
            Settings… <MenubarShortcut>⌘,</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger className="h-7 px-2 text-xs">Help</MenubarTrigger>
        <MenubarContent className="w-max max-w-[calc(100vw-1rem)]">
          <MenubarItem className="whitespace-nowrap">Keyboard shortcuts</MenubarItem>
          <MenubarItem className="whitespace-nowrap">About Timeline</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
};
