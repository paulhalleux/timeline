import { useEffect, useState, type ReactNode, type RefObject } from "react";
import type { SubtitleMedia } from "@subtitle/platform";

import { MediaPlayerControls } from "./media-player-controls";

/** Native-decoded media surface with editor-owned controls. */
export const EditorMediaPlayer = ({
  media,
  mediaRef,
  cueTrackUrl,
  playing,
  overlay,
  onPlayingChange,
  onSeeked,
  onError,
}: {
  readonly media: SubtitleMedia;
  readonly mediaRef: RefObject<HTMLMediaElement | null>;
  readonly cueTrackUrl: string;
  readonly playing: boolean;
  readonly overlay?: ReactNode;
  readonly onPlayingChange: (playing: boolean) => void;
  readonly onSeeked: (element: HTMLMediaElement) => void;
  readonly onError: (message: string) => void;
}) => {
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Math.max(0, media.durationMs / 1_000));
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(Math.max(0, media.durationMs / 1_000));
  }, [media.id, media.durationMs]);

  const synchronizePresentation = (element: HTMLMediaElement): void => {
    setCurrentTime(element.currentTime);
    if (Number.isFinite(element.duration)) setDuration(element.duration);
  };
  const setElement = (element: HTMLMediaElement | null): void => {
    mediaRef.current = element;
  };
  const seek = (seconds: number): void => {
    const element = mediaRef.current;
    if (!element) return;
    element.currentTime = seconds;
    setCurrentTime(seconds);
  };
  const changeMuted = (nextMuted: boolean): void => {
    const element = mediaRef.current;
    if (element) element.muted = nextMuted;
    setMuted(nextMuted);
  };
  const changeVolume = (nextVolume: number): void => {
    const element = mediaRef.current;
    if (element) {
      element.volume = nextVolume;
      element.muted = nextVolume === 0;
    }
    setVolume(nextVolume);
    setMuted(nextVolume === 0);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-black">
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {media.kind === "video" ? (
          <video
            key={media.url}
            ref={setElement}
            src={media.url}
            aria-label={media.name}
            className="max-h-full max-w-full bg-black shadow-2xl"
            onLoadedMetadata={(event) => synchronizePresentation(event.currentTarget)}
            onPlay={() => onPlayingChange(true)}
            onPause={() => onPlayingChange(false)}
            onTimeUpdate={(event) => synchronizePresentation(event.currentTarget)}
            onSeeked={(event) => {
              synchronizePresentation(event.currentTarget);
              onSeeked(event.currentTarget);
            }}
            onError={() => onError("This browser could not decode the imported video.")}
          >
            <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
          </video>
        ) : (
          <div className="w-full max-w-xl rounded-lg border bg-card p-6 shadow-lg">
            <p className="mb-4 truncate text-center text-sm font-medium">{media.name}</p>
            <audio
              ref={setElement}
              src={media.url}
              aria-label={media.name}
              className="hidden"
              onLoadedMetadata={(event) => synchronizePresentation(event.currentTarget)}
              onPlay={() => onPlayingChange(true)}
              onPause={() => onPlayingChange(false)}
              onTimeUpdate={(event) => synchronizePresentation(event.currentTarget)}
              onSeeked={(event) => {
                synchronizePresentation(event.currentTarget);
                onSeeked(event.currentTarget);
              }}
              onError={() => onError("This browser could not decode the imported audio.")}
            >
              <track kind="captions" src={cueTrackUrl} srcLang="en" label="Subtitles" />
            </audio>
          </div>
        )}
        {overlay}
      </div>
      <MediaPlayerControls
        currentTime={currentTime}
        duration={duration}
        playing={playing}
        muted={muted}
        volume={volume}
        onPlayingChange={onPlayingChange}
        onSeek={seek}
        onMutedChange={changeMuted}
        onVolumeChange={changeVolume}
      />
    </div>
  );
};
