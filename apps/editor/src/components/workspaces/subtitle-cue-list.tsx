import { Button, Textarea } from "@ptl/ui";
import { Check, Plus } from "lucide-react";

const cues = [
  {
    id: 11,
    range: "00:00:14.080 → 00:00:17.920",
    text: "The first cut showed us where the rhythm was hiding.",
  },
  {
    id: 12,
    range: "00:00:18.400 → 00:00:22.120",
    text: "We built the workflow around the story, not the other way around.",
  },
  {
    id: 13,
    range: "00:00:22.560 → 00:00:25.040",
    text: "Every pause matters.",
  },
  {
    id: 14,
    range: "00:00:25.720 → 00:00:28.880",
    text: "That changed everything.",
  },
];

/** Scrollable mock cue editor for the active subtitle track. */
export const SubtitleCueList = () => (
  <section className="flex h-full min-h-0 w-[38%] min-w-56 max-w-80 shrink-0 flex-col border-r bg-background">
    <header className="flex h-9 shrink-0 items-center gap-2 border-b px-3">
      <span className="text-xs font-medium">English cues</span>
      <span className="ml-auto rounded-full bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">
        34
      </span>
      <Button variant="ghost" size="icon-xs" aria-label="Add subtitle cue">
        <Plus />
      </Button>
    </header>
    <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2">
      {cues.map((cue) => (
        <article
          key={cue.id}
          className={
            cue.id === 12
              ? "rounded-md border border-primary/60 bg-primary/5 p-2 shadow-sm"
              : "rounded-md border bg-card p-2"
          }
        >
          <div className="mb-1.5 flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
            <span>#{cue.id}</span>
            <span>{cue.range}</span>
            {cue.id === 12 ? <Check className="ml-auto size-3 text-primary" /> : null}
          </div>
          <Textarea
            aria-label={`Subtitle cue ${cue.id}`}
            className="min-h-16 resize-none border-0 bg-transparent p-0 text-xs shadow-none focus-visible:ring-0"
            defaultValue={cue.text}
          />
        </article>
      ))}
    </div>
  </section>
);
