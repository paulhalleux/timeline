import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Input, Textarea } from "@ptl/ui";
import { subtitlePlugin } from "@subtitle/platform";
import {
  millisecondsToSubtitleTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";

/** Edits the currently selected subtitle cue through platform actions. */
export const InspectorPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const selectedCueId = uiState.focusedCueId ?? uiState.selectedCueIds[0];
  const cue = documentState.document?.tracks
    .flatMap((track) => track.cues)
    .find((candidate) => candidate.id === selectedCueId);
  if (!cue) {
    return (
      <div className="p-3 text-xs text-muted-foreground">Select a subtitle cue to edit it.</div>
    );
  }

  return (
    <div className="space-y-3 p-3 text-xs">
      <label htmlFor="subtitle-cue-text" className="block space-y-1">
        <span className="text-muted-foreground">Text</span>
        <Textarea
          id="subtitle-cue-text"
          value={subtitleCueText(cue)}
          className="min-h-24 resize-none text-xs"
          onChange={(event) => {
            void platform.actions.execute(subtitle.actions.updateCueContent, {
              cueId: cue.id,
              content: [{ type: "text", value: event.currentTarget.value }],
            });
          }}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor="subtitle-cue-start" className="space-y-1">
          <span className="text-muted-foreground">Start (ms)</span>
          <Input
            id="subtitle-cue-start"
            type="number"
            value={subtitleTimeToMilliseconds(cue.timing.start)}
            className="h-8 text-xs"
            onChange={(event) => {
              void platform.actions.execute(subtitle.actions.updateCueTiming, {
                cueId: cue.id,
                timing: {
                  start: millisecondsToSubtitleTime(Number(event.currentTarget.value)),
                  end: cue.timing.end,
                },
              });
            }}
          />
        </label>
        <label htmlFor="subtitle-cue-end" className="space-y-1">
          <span className="text-muted-foreground">End (ms)</span>
          <Input
            id="subtitle-cue-end"
            type="number"
            value={subtitleTimeToMilliseconds(cue.timing.end)}
            className="h-8 text-xs"
            onChange={(event) => {
              void platform.actions.execute(subtitle.actions.updateCueTiming, {
                cueId: cue.id,
                timing: {
                  start: cue.timing.start,
                  end: millisecondsToSubtitleTime(Number(event.currentTarget.value)),
                },
              });
            }}
          />
        </label>
      </div>
    </div>
  );
};
