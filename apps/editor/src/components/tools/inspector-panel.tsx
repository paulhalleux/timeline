import { useEffect, useState } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Input, Separator, Textarea } from "@ptl/ui";
import { subtitlePlugin } from "@subtitle/platform";

import {
  formatTimelineTime,
  millisecondsToSubtitleTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";
import { AssCueInspector } from "./ass-cue-inspector";
import { BulkCueInspector } from "./bulk-cue-inspector";

/** Focused cue property editor, separate from cue navigation. */
export const InspectorPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const selectedCueId = uiState.focusedCueId ?? uiState.selectedCueIds[0];
  const cue = documentState.document?.tracks
    .flatMap((track) => track.cues)
    .find((candidate) => candidate.id === selectedCueId);
  const selectedCues =
    documentState.document?.tracks
      .flatMap((track) => track.cues)
      .filter((candidate) => uiState.selectedCueIds.includes(candidate.id)) ?? [];
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  useEffect(() => {
    setStart(cue ? String(Math.round(subtitleTimeToMilliseconds(cue.timing.start))) : "");
    setEnd(cue ? String(Math.round(subtitleTimeToMilliseconds(cue.timing.end))) : "");
  }, [cue]);

  if (uiState.selectedCueIds.length > 1) {
    return <BulkCueInspector cues={selectedCues} formatId={documentState.source?.formatId} />;
  }
  if (!cue) {
    return (
      <div className="grid h-full min-h-0 place-items-center p-4 text-center text-xs text-muted-foreground">
        <div>
          <p className="font-medium text-foreground/80">No cue selected</p>
          <p className="mt-1">Select a cue in the list or timeline.</p>
        </div>
      </div>
    );
  }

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
  const updatePresentation = (changes: Partial<typeof cue.settings>): void => {
    void platform.actions.execute(subtitle.actions.updateCueProperties, {
      cueId: cue.id,
      properties: {
        settings: { ...cue.settings, ...changes },
        styleIds: cue.styleIds,
        metadata: cue.metadata,
        extensions: cue.extensions,
      },
      groupId: `cue:${cue.id}:presentation`,
    });
  };

  return (
    <div className="h-full min-h-0 overflow-auto">
      <section className="space-y-2 p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Cue
          </h3>
          <span className="font-mono text-[9px] text-muted-foreground">{cue.id}</span>
        </div>
        <Textarea
          aria-label="Subtitle text"
          value={subtitleCueText(cue)}
          className="min-h-28 resize-y text-xs leading-relaxed"
          onChange={(event) =>
            subtitle.editor.execute(
              {
                type: "update-cue-content",
                cueId: cue.id,
                content: [{ type: "text", value: event.currentTarget.value }],
              },
              `cue:${cue.id}:text`,
            )
          }
        />
      </section>
      <Separator />
      <section className="space-y-3 p-3">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Timing
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <label
            htmlFor="inspector-cue-start"
            className="space-y-1 text-[10px] text-muted-foreground"
          >
            In
            <Input
              id="inspector-cue-start"
              aria-label="Cue start in milliseconds"
              type="number"
              value={start}
              className="h-8 font-mono text-[11px] text-foreground"
              onChange={(event) => setStart(event.currentTarget.value)}
              onBlur={commitTiming}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </label>
          <label
            htmlFor="inspector-cue-end"
            className="space-y-1 text-[10px] text-muted-foreground"
          >
            Out
            <Input
              id="inspector-cue-end"
              aria-label="Cue end in milliseconds"
              type="number"
              value={end}
              className="h-8 font-mono text-[11px] text-foreground"
              onChange={(event) => setEnd(event.currentTarget.value)}
              onBlur={commitTiming}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </label>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[10px]">
          <dt className="text-muted-foreground">Duration</dt>
          <dd className="font-mono">
            {formatTimelineTime(
              subtitleTimeToMilliseconds(cue.timing.end) -
                subtitleTimeToMilliseconds(cue.timing.start),
            )}
          </dd>
          <dt className="text-muted-foreground">Track</dt>
          <dd>
            {documentState.document?.tracks.find((track) =>
              track.cues.some((candidate) => candidate.id === cue.id),
            )?.label ?? "Subtitles"}
          </dd>
        </dl>
      </section>
      {documentState.source?.formatId !== "srt" ? (
        <>
          <Separator />
          <section className="space-y-3 p-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Presentation
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="inspector-horizontal-align"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Horizontal
                <select
                  id="inspector-horizontal-align"
                  aria-label="Horizontal alignment"
                  value={cue.settings.horizontalAlign ?? "center"}
                  className="h-8 w-full rounded-md border bg-background px-2 text-[11px] text-foreground"
                  onChange={(event) =>
                    updatePresentation({
                      horizontalAlign: event.currentTarget.value as "start" | "center" | "end",
                    })
                  }
                >
                  <option value="start">Start</option>
                  <option value="center">Center</option>
                  <option value="end">End</option>
                </select>
              </label>
              <label
                htmlFor="inspector-vertical-align"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Vertical
                <select
                  id="inspector-vertical-align"
                  aria-label="Vertical alignment"
                  value={cue.settings.verticalAlign ?? "bottom"}
                  className="h-8 w-full rounded-md border bg-background px-2 text-[11px] text-foreground"
                  onChange={(event) =>
                    updatePresentation({
                      verticalAlign: event.currentTarget.value as "top" | "middle" | "bottom",
                    })
                  }
                >
                  <option value="top">Top</option>
                  <option value="middle">Middle</option>
                  <option value="bottom">Bottom</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="inspector-cue-width"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Width %
                <Input
                  id="inspector-cue-width"
                  aria-label="Cue width"
                  type="number"
                  min={1}
                  max={100}
                  value={cue.settings.size?.width?.value ?? 90}
                  className="h-8"
                  onChange={(event) =>
                    updatePresentation({
                      size: {
                        ...cue.settings.size,
                        width: {
                          value: Number(event.currentTarget.value),
                          unit: "%",
                        },
                      },
                    })
                  }
                />
              </label>
              <label
                htmlFor="inspector-cue-height"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Height %
                <Input
                  id="inspector-cue-height"
                  aria-label="Cue height"
                  type="number"
                  min={1}
                  max={100}
                  value={cue.settings.size?.height?.value ?? 20}
                  className="h-8"
                  onChange={(event) =>
                    updatePresentation({
                      size: {
                        ...cue.settings.size,
                        height: {
                          value: Number(event.currentTarget.value),
                          unit: "%",
                        },
                      },
                    })
                  }
                />
              </label>
            </div>
          </section>
        </>
      ) : null}
      {documentState.source?.formatId === "ass" ? <AssCueInspector cues={[cue]} /> : null}
    </div>
  );
};
