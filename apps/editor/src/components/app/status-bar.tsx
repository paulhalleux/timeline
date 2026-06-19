import { CircleCheck, Film, Gauge } from "lucide-react";

/** Compact editor status bar. */
export const StatusBar = () => (
  <footer className="flex h-6 shrink-0 items-center gap-4 border-t bg-muted/30 px-2 text-[10px] text-muted-foreground">
    <span className="flex items-center gap-1">
      <CircleCheck className="size-3 text-emerald-500" />
      Saved
    </span>
    <span className="flex items-center gap-1">
      <Film className="size-3" />
      1920×1080 · 25 fps
    </span>
    <span className="ml-auto flex items-center gap-1">
      <Gauge className="size-3" />
      00:00:31.240
    </span>
  </footer>
);
