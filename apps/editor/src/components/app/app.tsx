import { useState } from "react";
import { DockRoot } from "@ptl/dock-react";
import { ShortcutScopeElement } from "@ptl/platform-react";
import { subtitleEditorScope, subtitleFileMenu } from "@subtitle/platform";

import { EditorMenubar } from "./editor-menubar";
import { SettingsModal } from "@/components/settings/settings-modal";
import { usePlatform } from "@ptl/platform-react";
import { timelinePlugin } from "@/platform/timeline-plugin";
import { ModalHost } from "./modal-host";
import { searchPlugin } from "@/platform/search-plugin";

/** First complete editor shell composed from platform and Dock adapters. */
export const App = () => {
  const platform = usePlatform();
  const timeline = platform.plugins.get(timelinePlugin);
  const search = platform.plugins.get(searchPlugin);
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <ShortcutScopeElement
      scope={subtitleEditorScope}
      className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background"
    >
      <header className="flex h-9 shrink-0 items-center border-b bg-muted/20 px-2">
        <div className="mr-2 flex items-center gap-2">
          <div className="size-4 rounded bg-linear-to-br from-sky-400 to-violet-500" />
          <span className="text-xs font-semibold tracking-tight">Timeline</span>
        </div>
        <EditorMenubar
          contextual={[
            {
              id: "subtitle",
              menus: [subtitleFileMenu],
            },
            {
              id: "edit",
              menus: [search.menu],
            },
            {
              id: "timeline",
              menus: [timeline.menu],
            },
          ]}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      </header>
      <DockRoot className="min-h-0 flex-1" />
      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      <ModalHost />
    </ShortcutScopeElement>
  );
};
