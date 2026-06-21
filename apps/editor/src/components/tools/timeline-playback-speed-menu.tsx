import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ptl/ui";
import { Check, Gauge } from "lucide-react";

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/** Compact shadcn playback-speed selector for the timeline transport. */
export const TimelinePlaybackSpeedMenu = ({
  rate,
  onRateChange,
}: {
  readonly rate: number;
  readonly onRateChange: (rate: number) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button variant="ghost" size="sm" className="h-6 gap-1 px-1.5 font-mono text-[10px]">
          <Gauge className="size-3" />
          {rate}×
        </Button>
      }
    />
    <DropdownMenuContent align="center" className="min-w-24">
      {PLAYBACK_RATES.map((candidate) => (
        <DropdownMenuItem key={candidate} onClick={() => onRateChange(candidate)}>
          <span className="font-mono">{candidate}×</span>
          {candidate === rate ? <Check className="ml-auto" /> : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);
