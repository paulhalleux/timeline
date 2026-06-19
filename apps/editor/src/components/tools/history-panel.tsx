import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button } from "@ptl/ui";
import { Redo2, Undo2 } from "lucide-react";
import { subtitlePlugin } from "@subtitle/platform";

/** Undo and redo controls backed by the subtitle session history. */
export const HistoryPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const history = useStore(subtitle.editor.historyState);
  const document = useStore(subtitle.editor.documentState);
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-2 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          disabled={!history.canUndo}
          onClick={() => void platform.actions.execute(subtitle.actions.undo)}
        >
          <Undo2 />
          Undo
        </Button>
        <Button
          variant="outline"
          disabled={!history.canRedo}
          onClick={() => void platform.actions.execute(subtitle.actions.redo)}
        >
          <Redo2 />
          Redo
        </Button>
      </div>
      <p className="text-muted-foreground">
        Revision {document.revision} · {document.dirty ? "Unsaved changes" : "Saved"}
      </p>
    </div>
  );
};
