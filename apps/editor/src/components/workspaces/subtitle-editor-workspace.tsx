import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@ptl/store/react";
import { subtitlePlugin } from "@subtitle/platform";
import { usePlatform } from "@ptl/platform-react";
import { PlayheadModule } from "@ptl/timeline-core";

import { SubtitlePreviewScene } from "./subtitle-preview-scene";
import { EditorMediaPlayer } from "./editor-media-player";
import { useMediaTimelineSynchronization } from "./use-media-timeline-synchronization";
import { createCueTrackUrl } from "@/platform/subtitle-captions";
import { timelinePlugin } from "@/platform/timeline-plugin";
import { millisecondsToSubtitleTime, subtitleTimeToMilliseconds } from "@/platform/subtitle-time";

/** Media player workspace with canonical subtitle preview output. */
export const SubtitleEditorWorkspace = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const timeline = platform.plugins.get(timelinePlugin);
  const timelineState = useStore(timeline.state);
  const followPlayhead = useStore(platform.settings.select(timeline.settings.followPlayhead));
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
  const positionMs = subtitleTimeToMilliseconds(uiState.playhead);
  const stopRejectedPlayback = useCallback(
    () => subtitle.editor.setPlaying(false),
    [subtitle.editor],
  );
  const publishMediaPosition = useCallback(
    (nextPositionMs: number): void => {
      subtitle.editor.setPlayhead(millisecondsToSubtitleTime(nextPositionMs));
      PlayheadModule.for(timeline.timeline).setPosition(nextPositionMs);
      if (followPlayhead) {
        timeline.timeline.setCurrentPosition(
          Math.max(0, nextPositionMs - timeline.timeline.getVisibleRange() / 2),
        );
      }
    },
    [followPlayhead, subtitle.editor, timeline.timeline],
  );
  const loop = useMemo(
    () =>
      timelineState.loopMode === "region" && timelineState.loopRegion
        ? {
            startMs: timelineState.loopRegion.start,
            endMs: timelineState.loopRegion.end,
          }
        : timelineState.loopMode === "content" && media
          ? { startMs: 0 }
          : undefined,
    [media, timelineState.loopMode, timelineState.loopRegion],
  );

  useEffect(() => {
    setMediaError(undefined);
  }, [media?.url]);

  useMediaTimelineSynchronization({
    mediaRef: mediaElement,
    mediaUrl: media?.url,
    playing: uiState.playing,
    playbackRate: timelineState.playbackRate,
    positionMs,
    seekRevision: timelineState.seekRevision,
    loop,
    onPositionChange: publishMediaPosition,
    onPlaybackRejected: stopRejectedPlayback,
  });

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
