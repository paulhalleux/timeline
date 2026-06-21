import { useEffect, useMemo, useRef, useState } from "react";
import { usePlatform } from "@ptl/platform-react";
import { useStore } from "@ptl/store/react";
import { Button, Input, cn } from "@ptl/ui";
import { findSubtitleText } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";
import { CaseSensitive, ReplaceAll, WholeWord } from "lucide-react";
import type { ModalContentProps } from "@/platform/modal-host-plugin";

/** Document-wide subtitle find and replace modal content. */
export const SubtitleSearchModalContent = ({ close }: ModalContentProps) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const queryInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [message, setMessage] = useState<string>();
  const searchOptions = useMemo(
    () => ({ query, caseSensitive, wholeWord }),
    [caseSensitive, query, wholeWord],
  );
  const matches = useMemo(
    () => (documentState.document ? findSubtitleText(documentState.document, searchOptions) : []),
    [documentState.document, searchOptions],
  );
  const totalMatches = matches.reduce((count, match) => count + match.matchCount, 0);
  useEffect(() => {
    queryInput.current?.focus();
  }, []);
  const replace = async (cueIds?: readonly (typeof matches)[number]["cueId"][]): Promise<void> => {
    const count = await platform.actions.execute(subtitle.actions.replaceText, {
      ...searchOptions,
      replacement,
      cueIds,
    });
    setMessage(count === 1 ? "Replaced 1 match." : `Replaced ${count} matches.`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b p-4">
        <Input
          ref={queryInput}
          aria-label="Find subtitle text"
          placeholder="Find"
          value={query}
          className="h-9 text-xs"
          onChange={(event) => {
            setQuery(event.currentTarget.value);
            setMessage(undefined);
          }}
        />
        <Input
          aria-label="Replace subtitle text"
          placeholder="Replace with"
          value={replacement}
          className="h-9 text-xs"
          onChange={(event) => setReplacement(event.currentTarget.value)}
        />
        <div className="flex items-center gap-1">
          <Button
            variant={caseSensitive ? "secondary" : "ghost"}
            size="icon-xs"
            aria-label="Match case"
            aria-pressed={caseSensitive}
            title="Match case"
            onClick={() => setCaseSensitive((value) => !value)}
          >
            <CaseSensitive />
          </Button>
          <Button
            variant={wholeWord ? "secondary" : "ghost"}
            size="icon-xs"
            aria-label="Match whole word"
            aria-pressed={wholeWord}
            title="Match whole word"
            onClick={() => setWholeWord((value) => !value)}
          >
            <WholeWord />
          </Button>
          <span className="ml-1 text-[10px] text-muted-foreground">
            {query ? `${totalMatches} match${totalMatches === 1 ? "" : "es"}` : "Enter search text"}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto h-8 gap-1 text-[11px]"
            disabled={totalMatches === 0}
            onClick={() => void replace()}
          >
            <ReplaceAll className="size-3" />
            Replace all
          </Button>
        </div>
        {message ? <p className="text-[10px] text-muted-foreground">{message}</p> : null}
      </div>
      <ol className="min-h-0 flex-1 overflow-auto">
        {query && matches.length === 0 ? (
          <li className="p-5 text-center text-[10px] text-muted-foreground">No matches found.</li>
        ) : null}
        {matches.map((match) => {
          const cue = documentState.document?.tracks
            .flatMap((track) => track.cues)
            .find((candidate) => candidate.id === match.cueId);
          return (
            <li key={match.cueId} className="border-b">
              <div
                className={cn(
                  "group flex items-start gap-2 px-2 py-2 hover:bg-muted/40",
                  !cue && "opacity-50",
                )}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  disabled={!cue}
                  onClick={() => {
                    subtitle.editor.setSelection([match.cueId], match.cueId);
                    if (cue) subtitle.editor.setPlayhead(cue.timing.start);
                  }}
                >
                  <span className="line-clamp-2 block text-[11px] leading-4">{match.text}</span>
                  <span className="mt-1 block text-[9px] text-muted-foreground">
                    {match.matchCount} match{match.matchCount === 1 ? "" : "es"}
                  </span>
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 px-2 text-[10px]"
                  onClick={() => void replace([match.cueId])}
                >
                  Replace
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex shrink-0 justify-end border-t p-3">
        <Button variant="outline" size="sm" onClick={close}>
          Close
        </Button>
      </div>
    </div>
  );
};
