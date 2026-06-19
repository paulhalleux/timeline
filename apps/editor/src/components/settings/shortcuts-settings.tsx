import { useMemo, useState } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Input } from "@ptl/ui";
import { Search } from "lucide-react";

import { ShortcutRow } from "./shortcut-row";

/** Searchable editor for platform shortcut overrides. */
export const ShortcutsSettings = () => {
  const platform = usePlatform();
  const shortcuts = useStore(platform.keymap.shortcuts);
  const [query, setQuery] = useState("");
  const visibleShortcuts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return shortcuts;
    return shortcuts.filter((shortcut) =>
      [shortcut.action.title, shortcut.action.category, shortcut.displayLabel, shortcut.id]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase().includes(normalizedQuery)),
    );
  }, [query, shortcuts]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0">
        <div className="text-sm font-medium">Keyboard shortcuts</div>
        <p className="mt-1 text-xs text-muted-foreground">
          Click a binding to record a replacement. Overrides apply immediately.
        </p>
        <div className="relative mt-4">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className="h-8 pl-8 text-xs"
            placeholder="Search shortcuts"
          />
        </div>
      </div>
      <div className="mt-3 min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
        {visibleShortcuts.map((shortcut) => (
          <ShortcutRow key={shortcut.id} keymap={platform.keymap} shortcut={shortcut} />
        ))}
        {visibleShortcuts.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">No matching shortcuts.</p>
        ) : null}
      </div>
    </div>
  );
};
