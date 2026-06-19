import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { subtitlePlugin } from "@subtitle/platform";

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
        <li key={`${diagnostic.code}-${index}`} className="rounded border p-2">
          <span className="font-medium capitalize">{diagnostic.severity}</span>
          <span className="ml-2 text-muted-foreground">{diagnostic.message}</span>
        </li>
      ))}
    </ul>
  );
};
