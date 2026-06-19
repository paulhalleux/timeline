import { useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button } from "@ptl/ui";
import { FileText, Film, Music } from "lucide-react";
import { subtitlePlugin } from "@subtitle/platform";

/** File import controls backed by subtitle-editor platform actions. */
export const ProjectPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string>();

  const importSubtitle = async (file: File): Promise<void> => {
    if (!file.name.toLocaleLowerCase().endsWith(".srt")) {
      setImportMessage("Select a SubRip subtitle file with the .srt extension.");
      return;
    }
    try {
      const imported = await platform.actions.execute(subtitle.actions.openSubtitle, {
        fileName: file.name,
        mimeType: file.type || undefined,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      const cueCount = imported.document.tracks.reduce(
        (count, track) => count + track.cues.length,
        0,
      );
      setImportMessage(`Imported ${file.name} · ${cueCount} cues`);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Subtitle import failed.");
    }
  };
  const importMedia = async (file: File): Promise<void> => {
    await platform.actions.execute(subtitle.actions.importMedia, {
      name: file.name,
      type: file.type,
      data: await file.arrayBuffer(),
      url: URL.createObjectURL(file),
    });
  };

  return (
    <div className="space-y-2 p-2">
      <Button
        variant="outline"
        className="w-full justify-start"
        onClick={() => subtitleInput.current?.click()}
      >
        <FileText />
        Import subtitles
      </Button>
      <Button
        variant="outline"
        className="w-full justify-start"
        onClick={() => mediaInput.current?.click()}
      >
        <Film />
        Import video or audio
      </Button>
      <p className="flex items-center gap-1.5 px-1 text-[10px] text-muted-foreground">
        <Music className="size-3" />
        SRT, audio, and video are supported in this first slice.
      </p>
      {importMessage ? (
        <output className="rounded border bg-muted/40 px-2 py-1.5 text-[10px] text-muted-foreground">
          {importMessage}
        </output>
      ) : null}
      {documentState.document ? (
        <p className="truncate px-1 text-[10px] text-muted-foreground">
          Document:{" "}
          {documentState.document.metadata.title ??
            fileNameFromSource(documentState.source?.fileName)}
          {" · "}
          {documentState.document.tracks.reduce(
            (count, track) => count + track.cues.length,
            0,
          )}{" "}
          cues
        </p>
      ) : null}
      <input
        ref={subtitleInput}
        aria-label="Subtitle document file"
        className="hidden"
        type="file"
        accept=".srt,.vtt,.ass,.ssa,text/srt,text/vtt,application/x-subrip"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importSubtitle(file);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={mediaInput}
        aria-label="Audio or video file"
        className="hidden"
        type="file"
        accept="audio/*,video/*"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importMedia(file);
        }}
      />
    </div>
  );
};

const fileNameFromSource = (fileName: string | undefined): string => fileName ?? "Untitled";
