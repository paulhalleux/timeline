import { Minus, Plus, SkipBack, Play } from "lucide-react";
import { Button } from "@ptl/ui";

const clips = [
  { left: "3%", width: "18%", label: "The first cut...", tone: "bg-violet-500/70" },
  { left: "24%", width: "27%", label: "We built the workflow...", tone: "bg-sky-500/70" },
  { left: "54%", width: "21%", label: "Every pause matters.", tone: "bg-emerald-500/70" },
  { left: "78%", width: "18%", label: "That changed everything.", tone: "bg-amber-500/70" },
];

/** Subtitle cue timeline with transport, ruler, waveform, and playhead. */
export const TimelinePanel = () => (
  <div className="flex h-full min-h-40 flex-col">
    <div className="flex h-9 items-center gap-1 border-b px-2">
      <Button variant="ghost" size="icon-xs">
        <SkipBack />
      </Button>
      <Button variant="secondary" size="icon-xs">
        <Play />
      </Button>
      <span className="ml-2 font-mono text-[11px]">00:00:18:10</span>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon-xs">
          <Minus />
        </Button>
        <div className="h-1.5 w-20 rounded-full bg-muted">
          <div className="h-full w-2/3 rounded-full bg-primary" />
        </div>
        <Button variant="ghost" size="icon-xs">
          <Plus />
        </Button>
      </div>
    </div>
    <div className="relative min-h-0 flex-1 overflow-hidden bg-muted/10">
      <div className="absolute inset-x-0 top-0 flex h-6 justify-between border-b px-2 pt-1 font-mono text-[9px] text-muted-foreground">
        {["00:00", "00:05", "00:10", "00:15", "00:20", "00:25", "00:30"].map((time) => (
          <span key={time}>{time}</span>
        ))}
      </div>
      <div className="absolute inset-x-0 top-8 h-10 border-y bg-background/70">
        {clips.map((clip) => (
          <div
            key={clip.label}
            className={`absolute top-1 h-8 rounded px-2 py-1 text-[10px] text-white ${clip.tone}`}
            style={{ left: clip.left, width: clip.width }}
          >
            {clip.label}
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 top-20 h-12 border-y bg-background/40">
        <svg
          className="h-full w-full text-sky-500/60"
          preserveAspectRatio="none"
          viewBox="0 0 600 50"
        >
          <path
            fill="currentColor"
            d="M0 25 10 18 20 30 30 12 40 37 50 20 60 28 70 8 80 41 90 24 100 30 110 18 120 34 130 22 140 28 150 11 160 39 170 21 180 31 190 15 200 35 210 19 220 27 230 10 240 42 250 23 260 29 270 16 280 36 290 20 300 27 310 9 320 40 330 22 340 30 350 14 360 37 370 18 380 29 390 12 400 41 410 22 420 31 430 17 440 35 450 20 460 28 470 8 480 40 490 24 500 29 510 15 520 36 530 19 540 30 550 11 560 39 570 23 580 28 590 18 600 25V50H0Z"
          />
        </svg>
      </div>
      <div className="absolute top-0 bottom-0 left-[61%] w-px bg-red-500">
        <div className="-ml-1 h-2 w-2 rotate-45 bg-red-500" />
      </div>
    </div>
  </div>
);
