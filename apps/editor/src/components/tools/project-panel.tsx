import { useRef } from "react";
import { usePlatform } from "@ptl/platform-react";
import { Button } from "@ptl/ui";
import { FileText, Film, Music } from "lucide-react";
import { subtitleEditorPlugin } from "@ptl/subtitle-editor-core";

/** File import controls backed by subtitle-editor platform actions. */
export const ProjectPanel = () => {
  const platform = usePlatform();
  const editor = platform.plugins.get(subtitleEditorPlugin);
  const subtitleInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);

  const importSubtitle = async (file: File): Promise<void> => {
    await platform.actions.execute(editor.actions.importSubtitles, {
      name: file.name,
      content: await file.text(),
    });
  };
  const importMedia = async (file: File): Promise<void> => {
    await platform.actions.execute(editor.actions.importMedia, {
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
      <input
        ref={subtitleInput}
        aria-label="Subtitle document file"
        className="hidden"
        type="file"
        accept=".srt"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void importSubtitle(file);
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
