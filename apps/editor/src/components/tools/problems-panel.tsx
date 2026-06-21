import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import { cn } from "@ptl/ui";

/** Scrollable diagnostics emitted by parsing and editing operations. */
export const ProblemsPanel = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const state = useStore(subtitle.editor.documentState);
  if (state.diagnostics.length === 0) {
    return <div className="p-3 text-xs text-muted-foreground">No subtitle problems.</div>;
  }
  return (
    <ul className="h-full min-h-0 space-y-1 overflow-auto p-2 text-xs">
      {state.diagnostics.map((diagnostic, index) => (
        <li key={`${diagnostic.code}-${index}`}>
          <button
            type="button"
            className={cn(
              "flex w-full items-start gap-2 rounded-md border p-2 text-left hover:bg-muted/40",
              diagnostic.severity === "error" && "border-destructive/40",
              diagnostic.severity === "warning" && "border-amber-500/30",
            )}
            onClick={() => {
              const cueId = diagnostic.location?.cueId;
              if (!cueId) return;
              const cue = state.document?.tracks
                .flatMap((track) => track.cues)
                .find((candidate) => candidate.id === cueId);
              subtitle.editor.setSelection([cueId], cueId);
              if (cue) subtitle.editor.setPlayhead(cue.timing.start);
            }}
          >
            {diagnostic.severity === "error" ? (
              <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            ) : diagnostic.severity === "warning" ? (
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
            ) : (
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            )}
            <span>
              <span className="block text-[10px] font-medium uppercase tracking-wide">
                {diagnostic.code.replaceAll("-", " ")}
              </span>
              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                {diagnostic.message}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};
