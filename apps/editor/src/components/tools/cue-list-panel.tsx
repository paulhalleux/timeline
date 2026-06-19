import { useMemo } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button } from "@ptl/ui";
import { subtitlePlugin } from "@subtitle/platform";
import { Merge, Plus, Scissors, Trash2 } from "lucide-react";

import { CueEditorRow } from "@/components/workspaces/cue-editor-row";
import { formatTimelineTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

/** Independent dock panel for cue selection, timing, text, and bulk edits. */
export const CueListPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b px-2">
        <span className="mr-auto font-mono text-[10px] text-muted-foreground">
          {formatTimelineTime(subtitleTimeToMilliseconds(uiState.playhead))}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Add cue at playhead"
          disabled={!documentState.document}
          onClick={() => void platform.actions.execute(subtitle.actions.addCue)}
        >
          <Plus />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Split selected cue at playhead"
          disabled={uiState.selectedCueIds.length !== 1}
          onClick={() => void platform.actions.execute(subtitle.actions.splitCue)}
        >
          <Scissors />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Merge selected cues"
          disabled={uiState.selectedCueIds.length < 2}
          onClick={() => void platform.actions.execute(subtitle.actions.mergeCues)}
        >
          <Merge />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Delete selected cues"
          disabled={uiState.selectedCueIds.length === 0}
          onClick={() => void platform.actions.execute(subtitle.actions.deleteCues)}
        >
          <Trash2 />
        </Button>
      </div>
      <div className="grid shrink-0 grid-cols-[22px_minmax(54px,72px)_minmax(54px,72px)_minmax(80px,1fr)] gap-1 border-b bg-muted/30 px-1.5 py-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
        <span />
        <span>Start</span>
        <span>End</span>
        <span>Text</span>
      </div>
      {cues.length === 0 ? (
        <div className="grid min-h-0 flex-1 place-items-center p-6 text-center text-xs text-muted-foreground">
          <div>
            <p>No cues yet.</p>
            <Button
              variant="link"
              className="mt-1 h-auto p-0 text-xs"
              disabled={!documentState.document}
              onClick={() => void platform.actions.execute(subtitle.actions.addCue)}
            >
              Add a cue at the playhead
            </Button>
          </div>
        </div>
      ) : (
        <ol className="min-h-0 flex-1 overflow-auto">
          {cues.map((cue) => (
            <CueEditorRow
              key={cue.id}
              cue={cue}
              selected={uiState.selectedCueIds.includes(cue.id)}
              selectedCueIds={uiState.selectedCueIds}
              onSeek={(candidate) => subtitle.editor.setPlayhead(candidate.timing.start)}
            />
          ))}
        </ol>
      )}
    </div>
  );
};
