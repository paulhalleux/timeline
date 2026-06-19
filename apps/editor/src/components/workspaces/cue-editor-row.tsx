import { useEffect, useState } from "react";
import { usePlatform } from "@ptl/platform-react";
import { Input, Textarea, cn } from "@ptl/ui";
import type { SubtitleCue, SubtitleCueId } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";

import {
  millisecondsToSubtitleTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";

/** Editable cue-list row with timing, text, and multi-selection behavior. */
export const CueEditorRow = ({
  cue,
  selected,
  selectedCueIds,
  onSeek,
}: {
  readonly cue: SubtitleCue;
  readonly selected: boolean;
  readonly selectedCueIds: readonly SubtitleCueId[];
  readonly onSeek: (cue: SubtitleCue) => void;
}) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const [text, setText] = useState(subtitleCueText(cue));
  const [start, setStart] = useState(
    String(Math.round(subtitleTimeToMilliseconds(cue.timing.start))),
  );
  const [end, setEnd] = useState(String(Math.round(subtitleTimeToMilliseconds(cue.timing.end))));

  useEffect(() => setText(subtitleCueText(cue)), [cue]);
  useEffect(
    () => setStart(String(Math.round(subtitleTimeToMilliseconds(cue.timing.start)))),
    [cue.timing.start],
  );
  useEffect(
    () => setEnd(String(Math.round(subtitleTimeToMilliseconds(cue.timing.end)))),
    [cue.timing.end],
  );

  const select = (checked: boolean): void => {
    const next = checked
      ? [...selectedCueIds.filter((id) => id !== cue.id), cue.id]
      : selectedCueIds.filter((id) => id !== cue.id);
    subtitle.editor.setSelection(next, cue.id);
    if (checked) onSeek(cue);
  };
  const commitTiming = (): void => {
    const startMs = Number(start);
    const endMs = Number(end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      setStart(String(Math.round(subtitleTimeToMilliseconds(cue.timing.start))));
      setEnd(String(Math.round(subtitleTimeToMilliseconds(cue.timing.end))));
      return;
    }
    void platform.actions.execute(subtitle.actions.updateCueTiming, {
      cueId: cue.id,
      timing: {
        start: millisecondsToSubtitleTime(startMs),
        end: millisecondsToSubtitleTime(endMs),
      },
    });
  };
  return (
    <li
      className={cn(
        "grid grid-cols-[22px_minmax(54px,72px)_minmax(54px,72px)_minmax(80px,1fr)] gap-1 border-b p-1.5",
        selected && "bg-primary/10",
      )}
    >
      <input
        type="checkbox"
        aria-label={`Select ${subtitleCueText(cue) || "cue"}`}
        checked={selected}
        className="mt-2 size-3.5 accent-primary"
        onChange={(event) => select(event.currentTarget.checked)}
      />
      <Input
        aria-label={`Start time for ${subtitleCueText(cue) || "cue"}`}
        type="number"
        value={start}
        className="h-7 px-1.5 font-mono text-[10px]"
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => setStart(event.currentTarget.value)}
        onBlur={commitTiming}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <Input
        aria-label={`End time for ${subtitleCueText(cue) || "cue"}`}
        type="number"
        value={end}
        className="h-7 px-1.5 font-mono text-[10px]"
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => setEnd(event.currentTarget.value)}
        onBlur={commitTiming}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
      <Textarea
        aria-label={`Text for cue starting at ${start} milliseconds`}
        value={text}
        className="min-h-7 resize-y px-2 py-1 text-[11px]"
        onClick={(event) => event.stopPropagation()}
        onFocus={() => subtitle.editor.setSelection([cue.id], cue.id)}
        onChange={(event) => {
          const value = event.currentTarget.value;
          setText(value);
          subtitle.editor.execute(
            {
              type: "update-cue-content",
              cueId: cue.id,
              content: [{ type: "text", value }],
            },
            `cue:${cue.id}:text`,
          );
        }}
      />
    </li>
  );
};
