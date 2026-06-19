import { useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Button } from "@ptl/ui";
import { Download, FilePlus2, FileText, Film, Music } from "lucide-react";
import { subtitlePlugin } from "@subtitle/platform";

import { downloadSubtitleExport } from "@/platform/browser-download";

/** File import controls backed by subtitle-editor platform actions. */
export const ProjectPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const formats = useStore(subtitle.editor.formats);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const [importMessage, setImportMessage] = useState<string>();

  const importSubtitle = async (file: File): Promise<void> => {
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
  const exportSubtitle = async (formatId: string): Promise<void> => {
    const format = formats.find((candidate) => candidate.id === formatId);
    if (!format || !documentState.document) return;
    const analysis = subtitle.editor.analyzeExport({ format });
    if (
      analysis.losses.length > 0 &&
      !window.confirm(
        `Exporting to ${format.name} will lose:\n\n${analysis.losses
          .map((loss) => `• ${loss.message}`)
          .join("\n")}\n\nContinue?`,
      )
    ) {
      return;
    }
    try {
      const result = await platform.actions.execute(subtitle.actions.exportSubtitle, {
        format,
        acknowledgeLosses: analysis.losses.length > 0,
      });
      downloadSubtitleExport(
        result,
        documentState.source?.fileName ?? documentState.document.metadata.title ?? "subtitles",
      );
      setImportMessage(`Exported ${format.name}`);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Subtitle export failed.");
    }
  };

  return (
    <div className="min-w-0 space-y-2 overflow-x-hidden p-2">
      <Button
        variant="outline"
        className="w-full justify-start"
        onClick={async () => {
          await platform.actions.execute(subtitle.actions.newSubtitle);
          setImportMessage("Created untitled subtitle document");
        }}
      >
        <FilePlus2 />
        New subtitle document
      </Button>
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
        SRT, WebVTT, ASS/SSA, audio, and video.
      </p>
      {importMessage ? (
        <output className="rounded border bg-muted/40 px-2 py-1.5 text-[10px] text-muted-foreground">
          {importMessage}
        </output>
      ) : null}
      {documentState.document ? (
        <>
          <p className="truncate px-1 text-[10px] text-muted-foreground">
            Document:{" "}
            {documentState.document.metadata.title ??
              fileNameFromSource(documentState.source?.fileName)}
            {" · "}
            {documentState.document.tracks.reduce(
              (count, track) => count + track.cues.length,
              0,
            )}{" "}
            cues {documentState.dirty ? "· modified" : ""}
          </p>
          <div className="space-y-1 border-t pt-2">
            <p className="px-1 text-[10px] font-medium text-muted-foreground">Export</p>
            {formats.map((format) => (
              <Button
                key={format.id}
                variant="ghost"
                className="h-8 w-full justify-start text-xs"
                onClick={() => void exportSubtitle(format.id)}
              >
                <Download />
                {format.name} (.{format.extensions[0]})
              </Button>
            ))}
          </div>
        </>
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
