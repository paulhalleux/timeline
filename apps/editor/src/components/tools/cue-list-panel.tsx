import { useMemo, useRef, useState, type MouseEvent } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button, cn } from "@ptl/ui";
import { subtitlePlugin } from "@subtitle/platform";
import { FilePlus2, Film, FolderOpen, Merge, Plus, Scissors, Trash2 } from "lucide-react";
import type { SubtitleCue } from "@subtitle/core";

import {
  formatTimelineTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";

const inferMediaType = (file: File): string => {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const types: Readonly<Record<string, string>> = {
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    flac: "audio/flac",
    m4a: "audio/mp4",
    aac: "audio/aac",
    mp4: "video/mp4",
    m4v: "video/mp4",
    mov: "video/quicktime",
    webm: "video/webm",
    mkv: "video/x-matroska",
  };
  return (extension && types[extension]) ?? "video/*";
};

/** Professional cue navigator; editing remains exclusively in Inspector. */
export const CueListPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>();
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );

  const openSubtitle = async (file: File): Promise<void> => {
    try {
      const result = await platform.actions.execute(subtitle.actions.openSubtitle, {
        fileName: file.name,
        mimeType: file.type || undefined,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      const count = result.document.tracks.reduce((total, track) => total + track.cues.length, 0);
      setMessage(`${file.name} · ${count} cues`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to open subtitles");
    }
  };

  const openMedia = async (file: File): Promise<void> => {
    const url = URL.createObjectURL(file);
    setMessage(`Loading ${file.name}…`);
    try {
      await platform.actions.execute(subtitle.actions.importMedia, {
        name: file.name,
        type: inferMediaType(file),
        data: await file.arrayBuffer(),
        url,
      });
      setMessage(`${file.name} loaded`);
    } catch (error) {
      URL.revokeObjectURL(url);
      setMessage(error instanceof Error ? error.message : "Unable to open media");
    }
  };

  const selectCue = (cue: SubtitleCue, event: MouseEvent): void => {
    const additive = event.metaKey || event.ctrlKey;
    const selected = uiState.selectedCueIds.includes(cue.id);
    const next = additive
      ? selected
        ? uiState.selectedCueIds.filter((id) => id !== cue.id)
        : [...uiState.selectedCueIds, cue.id]
      : [cue.id];
    subtitle.editor.setSelection(next, cue.id);
    subtitle.editor.setPlayhead(cue.timing.start);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center gap-0 border-b px-1">
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="New subtitle document"
          onClick={() => void platform.actions.execute(subtitle.actions.newSubtitle)}
        >
          <FilePlus2 />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Open subtitle document"
          onClick={() => subtitleInput.current?.click()}
        >
          <FolderOpen />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Open media"
          onClick={() => mediaInput.current?.click()}
        >
          <Film />
        </Button>
        <div className="mx-0.5 h-4 w-px bg-border" />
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
          aria-label="Split selected cue"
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
      <div className="flex h-6 shrink-0 items-center border-b bg-muted/15 px-2">
        <span className="font-mono text-[9px] tabular-nums text-muted-foreground">
          {formatTimelineTime(subtitleTimeToMilliseconds(uiState.playhead))}
        </span>
        <span className="ml-auto text-[9px] text-muted-foreground">
          {cues.length} {cues.length === 1 ? "cue" : "cues"}
        </span>
      </div>
      {message ? (
        <div className="truncate border-b bg-muted/20 px-2 py-1 text-[9px] text-muted-foreground">
          {message}
        </div>
      ) : null}
      <div className="grid shrink-0 grid-cols-[46px_1fr] gap-2 border-b bg-muted/25 px-2 py-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
        <span>In</span>
        <span>Subtitle</span>
      </div>
      {cues.length === 0 ? (
        <div className="grid min-h-0 flex-1 place-items-center p-5 text-center text-xs text-muted-foreground">
          <div>
            <p>{documentState.document ? "No cues" : "No subtitle document"}</p>
            <p className="mt-1 text-[10px]">
              {documentState.document
                ? "Add a cue at the playhead."
                : "Create or open a subtitle file."}
            </p>
          </div>
        </div>
      ) : (
        <ol className="min-h-0 flex-1 overflow-auto">
          {cues.map((cue, index) => {
            const selected = uiState.selectedCueIds.includes(cue.id);
            return (
              <li key={cue.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  className={cn(
                    "grid w-full grid-cols-[46px_1fr] gap-2 border-b border-border/60 px-2 py-1.5 text-left hover:bg-muted/40",
                    selected && "bg-primary/15 hover:bg-primary/20",
                  )}
                  onClick={(event) => selectCue(cue, event)}
                >
                  <span className="font-mono text-[9px] text-muted-foreground">
                    {formatTimelineTime(subtitleTimeToMilliseconds(cue.timing.start)).slice(3)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[11px]">
                      {subtitleCueText(cue) || "Empty subtitle"}
                    </span>
                    <span className="block text-[9px] text-muted-foreground">
                      #{index + 1} ·{" "}
                      {(
                        (subtitleTimeToMilliseconds(cue.timing.end) -
                          subtitleTimeToMilliseconds(cue.timing.start)) /
                        1_000
                      ).toFixed(2)}
                      s
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <input
        ref={subtitleInput}
        aria-label="Subtitle document file"
        className="hidden"
        type="file"
        accept=".srt,.vtt,.ass,.ssa,text/srt,text/vtt,application/x-subrip"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void openSubtitle(file);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={mediaInput}
        aria-label="Audio or video file"
        className="hidden"
        type="file"
        accept="audio/*,video/*,.mkv,.mov,.m4v"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void openMedia(file);
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
};
