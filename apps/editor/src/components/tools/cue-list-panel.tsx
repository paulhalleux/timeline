import { useMemo, useRef, useState, type MouseEvent } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button, Input, cn } from "@ptl/ui";
import { subtitlePlugin } from "@subtitle/platform";
import {
  FilePlus2,
  Film,
  FolderOpen,
  Merge,
  Plus,
  Search,
  Scissors,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import type { SubtitleCue } from "@subtitle/core";

import {
  formatTimelineTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";
import { CueListExportMenu } from "./cue-list-export-menu";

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
  const [query, setQuery] = useState("");
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );
  const visibleCues = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return cues;
    return cues.filter((cue) => subtitleCueText(cue).toLocaleLowerCase().includes(normalized));
  }, [cues, query]);
  const diagnosticsByCue = useMemo(
    () =>
      new Map(
        cues.map((cue) => [
          cue.id,
          documentState.diagnostics.filter((diagnostic) => diagnostic.location?.cueId === cue.id),
        ]),
      ),
    [cues, documentState.diagnostics],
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
    setMessage(`Loading ${file.name}…`);
    try {
      await platform.actions.execute(subtitle.actions.importMedia, {
        name: file.name,
        type: inferMediaType(file),
        data: await file.arrayBuffer(),
      });
      setMessage(`${file.name} loaded`);
    } catch (error) {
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
        <CueListExportMenu onError={setMessage} />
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
      {documentState.document ? (
        <button
          type="button"
          className={cn(
            "flex shrink-0 items-center gap-2 border-b px-2 py-2 text-left hover:bg-muted/40",
            uiState.selectedCueIds.length === 0 && "bg-primary/10",
          )}
          onClick={() => subtitle.editor.setSelection([])}
        >
          <div className="grid size-7 shrink-0 place-items-center rounded border bg-muted/40">
            <FolderOpen className="size-3.5 text-muted-foreground" />
          </div>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-medium">
              {documentState.document.metadata.title ??
                documentState.source?.fileName ??
                "Subtitle document"}
            </span>
            <span className="block truncate text-[9px] text-muted-foreground">
              {(documentState.source?.formatId ?? "canonical").toUpperCase()} ·{" "}
              {documentState.document.metadata.language ?? "Language not set"}
            </span>
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
            Document
          </span>
        </button>
      ) : null}
      {message ? (
        <div className="truncate border-b bg-muted/20 px-2 py-1 text-[9px] text-muted-foreground">
          {message}
        </div>
      ) : null}
      <div className="relative shrink-0 border-b p-1.5">
        <Search className="absolute top-1/2 left-3 size-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          aria-label="Filter cues"
          placeholder="Filter cues"
          className="h-7 pl-7 text-[10px]"
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </div>
      <div className="grid shrink-0 grid-cols-[52px_52px_1fr] gap-2 border-b bg-muted/25 px-2 py-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground">
        <span>In</span>
        <span>Out</span>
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
          {visibleCues.length === 0 ? (
            <li className="p-5 text-center text-[10px] text-muted-foreground">
              No cues match “{query.trim()}”.
            </li>
          ) : null}
          {visibleCues.map((cue) => {
            const selected = uiState.selectedCueIds.includes(cue.id);
            const index = cues.indexOf(cue);
            const diagnostics = diagnosticsByCue.get(cue.id) ?? [];
            return (
              <li key={cue.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  className={cn(
                    "grid w-full grid-cols-[52px_52px_1fr] items-start gap-2 border-b border-border/60 px-2 py-2 text-left hover:bg-muted/40",
                    selected && "bg-primary/15 hover:bg-primary/20",
                  )}
                  onClick={(event) => selectCue(cue, event)}
                >
                  <span className="font-mono text-[9px] text-muted-foreground">
                    {formatTimelineTime(subtitleTimeToMilliseconds(cue.timing.start)).slice(3)}
                  </span>
                  <span className="font-mono text-[9px] text-muted-foreground">
                    {formatTimelineTime(subtitleTimeToMilliseconds(cue.timing.end)).slice(3)}
                  </span>
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-start gap-1 text-[11px] leading-4">
                      <span className="line-clamp-2 min-w-0 flex-1">
                        {subtitleCueText(cue) || "Empty subtitle"}
                      </span>
                      {diagnostics.length > 0 ? (
                        <TriangleAlert
                          className="mt-0.5 size-3 shrink-0 text-amber-500"
                          aria-label={`${diagnostics.length} cue issue${diagnostics.length === 1 ? "" : "s"}`}
                        />
                      ) : null}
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
