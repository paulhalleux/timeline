import { Maximize2, Pause, Play, Volume2 } from "lucide-react";
import { Button } from "@ptl/ui";

import { SubtitleCueList } from "./subtitle-cue-list";

/** Central subtitle editing workspace with cue list and synchronized preview. */
export const EditorWorkspace = () => (
  <div className="flex h-full min-h-0 bg-neutral-950 text-neutral-100">
    <SubtitleCueList />
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#334155_0%,#111827_45%,#020617_100%)]" />
        <div className="absolute inset-8 overflow-hidden rounded-md border border-white/10 bg-black shadow-2xl">
          <div className="absolute inset-0 bg-[linear-gradient(125deg,rgba(14,116,144,.35),transparent_40%),linear-gradient(25deg,rgba(88,28,135,.28),transparent_50%)]" />
          <div className="absolute top-[18%] left-[14%] h-[48%] w-[36%] rounded-full bg-slate-700/80 blur-sm" />
          <div className="absolute right-[10%] bottom-[18%] h-[38%] w-[48%] skew-x-[-14deg] rounded-xl bg-slate-800/90" />
          <div className="absolute inset-x-[12%] bottom-[10%] rounded bg-black/75 px-5 py-3 text-center text-xl font-semibold tracking-tight shadow-lg">
            We built the workflow around the story,
            <br />
            not the other way around.
          </div>
          <div className="absolute top-3 left-3 rounded bg-black/60 px-2 py-1 text-[10px] uppercase tracking-widest text-white/70">
            Preview · 1080p
          </div>
        </div>
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-t border-white/10 bg-black/70 px-3">
        <Button variant="ghost" size="icon-sm" className="text-white hover:bg-white/10">
          <Play />
        </Button>
        <Button variant="ghost" size="icon-sm" className="text-white hover:bg-white/10">
          <Pause />
        </Button>
        <span className="font-mono text-[11px] text-white/70">00:00:18.400 / 00:00:31.240</span>
        <div className="mx-2 h-1 flex-1 rounded-full bg-white/15">
          <div className="h-full w-[59%] rounded-full bg-sky-400" />
        </div>
        <Volume2 className="size-4 text-white/70" />
        <Button variant="ghost" size="icon-sm" className="text-white hover:bg-white/10">
          <Maximize2 />
        </Button>
      </div>
    </div>
  </div>
);
