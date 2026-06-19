import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Input, Textarea } from "@ptl/ui";
import { subtitleEditorPlugin } from "@ptl/subtitle-editor-core";

/** Edits the currently selected subtitle cue through platform actions. */
export const InspectorPanel = () => {
  const platform = usePlatform();
  const editor = platform.plugins.get(subtitleEditorPlugin);
  const state = useStore(editor.state);
  const cue = state.document?.cues.find((candidate) => candidate.id === state.selectedCueId);
  if (!cue) {
    return (
      <div className="p-3 text-xs text-muted-foreground">Select a subtitle cue to edit it.</div>
    );
  }

  const update = (patch: {
    readonly text?: string;
    readonly startMs?: number;
    readonly endMs?: number;
  }): void => {
    void platform.actions.execute(editor.actions.updateSelectedCue, patch);
  };

  return (
    <div className="space-y-3 p-3 text-xs">
      <label htmlFor="subtitle-cue-text" className="block space-y-1">
        <span className="text-muted-foreground">Text</span>
        <Textarea
          id="subtitle-cue-text"
          value={cue.text}
          className="min-h-24 resize-none text-xs"
          onChange={(event) => update({ text: event.currentTarget.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor="subtitle-cue-start" className="space-y-1">
          <span className="text-muted-foreground">Start (ms)</span>
          <Input
            id="subtitle-cue-start"
            type="number"
            value={cue.startMs}
            className="h-8 text-xs"
            onChange={(event) => update({ startMs: Number(event.currentTarget.value) })}
          />
        </label>
        <label htmlFor="subtitle-cue-end" className="space-y-1">
          <span className="text-muted-foreground">End (ms)</span>
          <Input
            id="subtitle-cue-end"
            type="number"
            value={cue.endMs}
            className="h-8 text-xs"
            onChange={(event) => update({ endMs: Number(event.currentTarget.value) })}
          />
        </label>
      </div>
    </div>
  );
};
