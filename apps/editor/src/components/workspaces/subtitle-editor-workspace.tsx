import { useEffect, useMemo, useRef } from "react";
import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { cn } from "@ptl/ui";
import { containsTime } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";

import {
  millisecondsToSubtitleTime,
  subtitleCueText,
  subtitleTimeToMilliseconds,
} from "@/platform/subtitle-time";
import { createCueTrackUrl } from "@/platform/subtitle-captions";

/** Player and cue-list workspace driven by the canonical subtitle session. */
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
  const activeCues = cues.filter((cue) => containsTime(cue.timing, uiState.playhead));
  const cueTrackUrl = useMemo(() => createCueTrackUrl(cues), [cues]);

  useEffect(() => {
    const element = mediaElement.current;
    if (!element) return;
    if (uiState.playing) {
      void element.play();
    } else {
      element.pause();
    }
  }, [uiState.playing]);

  const synchronizeTime = (element: HTMLMediaElement): void =>
    subtitle.editor.setPlayhead(millisecondsToSubtitleTime(element.currentTime * 1_000));

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
      <section className="relative flex min-h-0 items-center justify-center overflow-hidden bg-black">
        {media?.kind === "video" ? (
          <video
            ref={mediaElement as React.RefObject<HTMLVideoElement>}
            src={media.url}
            controls
            aria-label={media.name}
            className="max-h-full max-w-full"
            onPlay={() => subtitle.editor.setPlaying(true)}
            onPause={() => subtitle.editor.setPlaying(false)}
            onTimeUpdate={(event) => synchronizeTime(event.currentTarget)}
          >
            <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
          </video>
        ) : media ? (
          <audio
            ref={mediaElement as React.RefObject<HTMLAudioElement>}
            src={media.url}
            controls
            aria-label={media.name}
            className="max-h-full max-w-full"
            onPlay={() => subtitle.editor.setPlaying(true)}
            onPause={() => subtitle.editor.setPlaying(false)}
            onTimeUpdate={(event) => synchronizeTime(event.currentTarget)}
          >
            <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
          </audio>
        ) : (
          <p className="text-sm text-white/60">Import media to preview subtitles.</p>
        )}
        {activeCues.length > 0 ? (
          <div className="pointer-events-none absolute inset-x-8 bottom-12 flex flex-col items-center gap-1">
            {activeCues.map((cue) => (
              <p
                key={cue.id}
                className="max-w-full rounded bg-black/80 px-3 py-1 text-center text-lg text-white"
              >
                {subtitleCueText(cue)}
              </p>
            ))}
          </div>
        ) : null}
      </section>
      <section className="min-h-0 overflow-auto border-l">
        <div className="sticky top-0 z-10 border-b bg-background px-3 py-2 text-xs font-medium">
          Cues · {subtitleTimeToMilliseconds(uiState.playhead).toFixed(0)} ms
        </div>
        <ol className="divide-y">
          {cues.map((cue) => {
            const selected = uiState.selectedCueIds.includes(cue.id);
            return (
              <li key={cue.id}>
                <button
                  type="button"
                  className={cn(
                    "grid w-full grid-cols-[74px_1fr] gap-2 px-3 py-2 text-left text-xs hover:bg-muted/50",
                    selected && "bg-primary/10",
                  )}
                  onClick={() => {
                    void platform.actions.execute(subtitle.actions.selectCue, {
                      cueId: cue.id,
                    });
                    subtitle.editor.setPlayhead(cue.timing.start);
                    if (mediaElement.current) {
                      mediaElement.current.currentTime =
                        subtitleTimeToMilliseconds(cue.timing.start) / 1_000;
                    }
                  }}
                >
                  <span className="font-mono text-muted-foreground">
                    {(subtitleTimeToMilliseconds(cue.timing.start) / 1_000).toFixed(2)}
                  </span>
                  <span>{subtitleCueText(cue) || "Empty cue"}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
};
