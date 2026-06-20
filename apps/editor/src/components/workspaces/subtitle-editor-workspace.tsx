import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { subtitlePlugin } from "@subtitle/platform";
import { usePlatform } from "@ptl/platform-react";

import { SubtitlePreviewScene } from "./subtitle-preview-scene";
import { EditorMediaPlayer } from "./editor-media-player";
import { createCueTrackUrl } from "@/platform/subtitle-captions";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

const PLAYING_MEDIA_DRIFT_TOLERANCE_SECONDS = 0.1;
const PAUSED_MEDIA_DRIFT_TOLERANCE_SECONDS = 0.01;

/** Media player workspace with canonical subtitle preview output. */
export const SubtitleEditorWorkspace = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const uiState = useStore(subtitle.editor.uiState);
  const media = useStore(subtitle.media);
  const mediaElement = useRef<HTMLMediaElement>(null);
  const [mediaError, setMediaError] = useState<string>();
  const cues = useMemo(
    () => documentState.document?.tracks.flatMap((track) => track.cues) ?? [],
    [documentState.document],
  );
  const cueTrackUrl = useMemo(() => createCueTrackUrl(cues), [cues]);

  useEffect(() => {
    setMediaError(undefined);
  }, [media?.url]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element) return;
    if (uiState.playing) {
      void element.play().catch(() => subtitle.editor.setPlaying(false));
    } else element.pause();
  }, [subtitle.editor, uiState.playing]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element) return;
    const positionMs = subtitleTimeToMilliseconds(uiState.playhead);
    const positionSeconds = positionMs / 1_000;
    const driftTolerance = uiState.playing
      ? PLAYING_MEDIA_DRIFT_TOLERANCE_SECONDS
      : PAUSED_MEDIA_DRIFT_TOLERANCE_SECONDS;
    if (Math.abs(element.currentTime - positionSeconds) > driftTolerance) {
      element.currentTime = positionSeconds;
    }
  }, [media?.url, uiState.playhead, uiState.playing]);

  return (
    <section className="relative flex h-full min-h-0 items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_center,hsl(var(--muted)/0.18),transparent_65%)]">
      {media ? (
        <EditorMediaPlayer
          media={media}
          mediaRef={mediaElement}
          cueTrackUrl={cueTrackUrl}
          playing={uiState.playing}
          overlay={
            documentState.document ? (
              <SubtitlePreviewScene
                document={documentState.document}
                time={uiState.playhead}
                onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
              />
            ) : undefined
          }
          onPlayingChange={(playing) => subtitle.editor.setPlaying(playing)}
          onSeek={(seconds) =>
            subtitle.editor.setPlayhead(millisecondsToSubtitleTime(seconds * 1_000))
          }
          onError={setMediaError}
        />
      ) : (
        <div className="max-w-sm text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full border bg-muted/40 text-xl">
            ▶
          </div>
          <p className="text-sm font-medium">No media loaded</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Open audio or video from the Cues panel to start editing.
          </p>
        </div>
      )}
      {mediaError ? (
        <div className="absolute top-3 rounded-md border border-destructive/40 bg-background/95 px-3 py-2 text-xs text-destructive shadow">
          {mediaError}
        </div>
      ) : null}
      {!media && documentState.document ? (
        <SubtitlePreviewScene
          document={documentState.document}
          time={uiState.playhead}
          onCueClick={(cueId) => subtitle.editor.setSelection([cueId], cueId)}
        />
      ) : null}
    </section>
  );
};
