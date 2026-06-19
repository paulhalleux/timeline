import { useState } from "react";
import { DockRoot } from "@ptl/dock-react";

import { EditorMenubar } from "./editor-menubar";
import { StatusBar } from "./status-bar";
import { SettingsModal } from "@/components/settings/settings-modal";

/** First complete editor shell composed from platform and Dock adapters. */
export const App = () => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
      <header className="flex h-9 shrink-0 items-center border-b bg-muted/20 px-2">
        <div className="mr-2 flex items-center gap-2">
          <div className="size-4 rounded bg-linear-to-br from-sky-400 to-violet-500" />
          <span className="text-xs font-semibold tracking-tight">Timeline</span>
        </div>
        <EditorMenubar onOpenSettings={() => setSettingsOpen(true)} />
        <div className="ml-auto text-[10px] text-muted-foreground">interview-en.srt · 100%</div>
      </header>
      <DockRoot className="min-h-0 flex-1" />
      <StatusBar />
      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
};
