import { useEffect, useMemo, useRef } from "react";
import { useStore } from "@ptl/store/react";
import { subtitlePlugin } from "@subtitle/platform";
import { usePlatform } from "@ptl/platform-react";

import { SubtitlePreviewScene } from "./subtitle-preview-scene";
import { createCueTrackUrl } from "@/platform/subtitle-captions";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

/** Media player workspace with canonical subtitle preview output. */
export const SubtitleEditorWorkspace = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const mediaElement = useRef<HTMLMediaElement>(null);
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );
  const cueTrackUrl = useMemo(() => createCueTrackUrl(cues), [cues]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element) return;
    if (uiState.playing) void element.play();
    else element.pause();
  }, [uiState.playing]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element || !Number.isFinite(element.duration)) return;
    const position = subtitleTimeToMilliseconds(uiState.playhead) / 1_000;
    if (Math.abs(element.currentTime - position) > 0.15) {
      element.currentTime = position;
    }
  }, [uiState.playhead]);

  const synchronizeTime = (element: HTMLMediaElement): void =>
    subtitle.editor.setPlayhead(millisecondsToSubtitleTime(element.currentTime * 1_000));

  return (
    <section className="relative flex h-full min-h-0 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,hsl(var(--muted)/0.18),transparent_65%)]">
      {media?.kind === "video" ? (
        <video
          ref={mediaElement as React.RefObject<HTMLVideoElement>}
          src={media.url}
          controls
          aria-label={media.name}
          className="max-h-full max-w-full bg-black shadow-2xl"
          onPlay={() => subtitle.editor.setPlaying(true)}
          onPause={() => subtitle.editor.setPlaying(false)}
          onTimeUpdate={(event) => synchronizeTime(event.currentTarget)}
        >
          <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
        </video>
      ) : media ? (
        <div className="w-full max-w-xl rounded-lg border bg-card p-6 shadow-lg">
          <p className="mb-4 truncate text-center text-sm font-medium">{media.name}</p>
          <audio
            ref={mediaElement as React.RefObject<HTMLAudioElement>}
            src={media.url}
            controls
            aria-label={media.name}
            className="w-full"
            onPlay={() => subtitle.editor.setPlaying(true)}
            onPause={() => subtitle.editor.setPlaying(false)}
            onTimeUpdate={(event) => synchronizeTime(event.currentTarget)}
          >
            <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
          </audio>
        </div>
      ) : (
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full border bg-muted/40 text-xl">
            ▶
          </div>
          <p className="text-sm font-medium">No media loaded</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Import audio or video from the Project panel. Subtitle editing remains available in Cue
            List and Timeline.
          </p>
        </div>
      )}
      {documentState.document ? (
        <SubtitlePreviewScene
          document={documentState.document}
          time={uiState.playhead}
          onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
        />
      ) : null}
    </section>
  );
};
