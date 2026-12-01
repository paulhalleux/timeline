import { Button } from "@ptl/ui";
import {
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelRightClose,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";

/** Primary navigation and cue-trim controls for the timeline transport. */
export const TimelineTransportButtons = ({
  playing,
  canTrim,
  onPreviousEdit,
  onStepBackward,
  onPlayingChange,
  onStepForward,
  onNextEdit,
  onTrimStart,
  onTrimEnd,
}: {
  readonly playing: boolean;
  readonly canTrim: boolean;
  readonly onPreviousEdit: () => void;
  readonly onStepBackward: () => void;
  readonly onPlayingChange: () => void;
  readonly onStepForward: () => void;
  readonly onNextEdit: () => void;
  readonly onTrimStart: () => void;
  readonly onTrimEnd: () => void;
}) => (
  <>
    <div className="flex items-center rounded-md border bg-background/70 p-0.5">
      <Button
        variant="ghost"
        size="icon-xs"
        title="Previous edit point"
        aria-label="Previous edit point"
        onClick={onPreviousEdit}
      >
        <SkipBack />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        title="Step one frame backward"
        aria-label="Step one frame backward"
        onClick={onStepBackward}
      >
        <ChevronLeft />
      </Button>
      <Button
        variant={playing ? "secondary" : "ghost"}
        size="icon-xs"
        title={playing ? "Pause" : "Play"}
        aria-label={playing ? "Pause timeline" : "Play timeline"}
        onClick={onPlayingChange}
      >
        {playing ? <Pause /> : <Play />}
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        title="Step one frame forward"
        aria-label="Step one frame forward"
        onClick={onStepForward}
      >
        <ChevronRight />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        title="Next edit point"
        aria-label="Next edit point"
        onClick={onNextEdit}
      >
        <SkipForward />
      </Button>
    </div>
    <div className="flex items-center rounded-md border bg-background/70 p-0.5">
      <Button
        variant="ghost"
        size="icon-xs"
        disabled={!canTrim}
        title="Trim selected cue start to playhead"
        aria-label="Trim cue start to playhead"
        onClick={onTrimStart}
      >
        <PanelLeftClose />
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        disabled={!canTrim}
        title="Trim selected cue end to playhead"
        aria-label="Trim cue end to playhead"
        onClick={onTrimEnd}
      >
        <PanelRightClose />
      </Button>
    </div>
  </>
);
