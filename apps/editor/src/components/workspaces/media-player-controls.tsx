import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@ptl/ui";

const formatMediaTime = (seconds: number): string => {
  const value = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hours = Math.floor(value / 3_600);
  const minutes = Math.floor((value % 3_600) / 60);
  const remainder = Math.floor(value % 60);
  return `${hours > 0 ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
};

/** Editor media transport controls backed by the native media element. */
export const MediaPlayerControls = ({
  currentTime,
  duration,
  playing,
  muted,
  volume,
  onPlayingChange,
  onSeek,
  onMutedChange,
  onVolumeChange,
}: {
  readonly currentTime: number;
  readonly duration: number;
  readonly playing: boolean;
  readonly muted: boolean;
  readonly volume: number;
  readonly onPlayingChange: (playing: boolean) => void;
  readonly onSeek: (seconds: number) => void;
  readonly onMutedChange: (muted: boolean) => void;
  readonly onVolumeChange: (volume: number) => void;
}) => (
  <div className="flex h-10 shrink-0 items-center gap-2 border-t bg-background/95 px-2">
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={playing ? "Pause media" : "Play media"}
      onClick={() => onPlayingChange(!playing)}
    >
      {playing ? <Pause /> : <Play />}
    </Button>
    <span className="w-24 font-mono text-[10px] tabular-nums">
      {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
    </span>
    <input
      type="range"
      aria-label="Media position"
      min={0}
      max={Math.max(duration, 0.001)}
      step={0.001}
      value={Math.min(currentTime, Math.max(duration, 0.001))}
      className="h-1 min-w-20 flex-1 cursor-ew-resize accent-primary"
      onChange={(event) => onSeek(Number(event.currentTarget.value))}
    />
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={muted ? "Unmute media" : "Mute media"}
      onClick={() => onMutedChange(!muted)}
    >
      {muted ? <VolumeX /> : <Volume2 />}
    </Button>
    <input
      type="range"
      aria-label="Media volume"
      min={0}
      max={1}
      step={0.01}
      value={muted ? 0 : volume}
      className="h-1 w-20 cursor-ew-resize accent-primary"
      onChange={(event) => onVolumeChange(Number(event.currentTarget.value))}
    />
  </div>
);
