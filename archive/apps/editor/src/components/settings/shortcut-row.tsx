import { useState } from "react";
import type { KeymapService, ResolvedShortcut } from "@ptl/platform-core";
import { useShortcutRecorder } from "@ptl/platform-react";
import { Button, cn } from "@ptl/ui";
import { CircleAlert, Pencil, RotateCcw, Trash2 } from "lucide-react";

/** Editable row for one resolved platform shortcut. */
export const ShortcutRow = ({
  keymap,
  shortcut,
}: {
  readonly keymap: KeymapService;
  readonly shortcut: ResolvedShortcut;
}) => {
  const [message, setMessage] = useState<string>();
  const hasOverride = shortcut.disabled || shortcut.hotkey !== shortcut.definition.hotkey;
  const recorder = useShortcutRecorder({
    onRecord: (hotkey) => {
      keymap.setOverride(shortcut.definition, { type: "replace", hotkey });
      setMessage(undefined);
      void keymap.flush();
    },
    onCancel: () => setMessage(undefined),
    onClear: () => {
      keymap.setOverride(shortcut.definition, { type: "disable" });
      setMessage(undefined);
      void keymap.flush();
    },
  });

  const startRecording = (): void => {
    setMessage("Press a shortcut. Escape cancels; Delete disables it.");
    recorder.startRecording();
  };

  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md border px-3 py-2.5",
        shortcut.conflicted && "border-amber-500/50 bg-amber-500/5",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-xs font-medium">
          <span className="truncate">{shortcut.action.title}</span>
          {shortcut.conflicted ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
              <CircleAlert className="size-3" />
              Conflict
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 text-[10px] text-muted-foreground">
          {message ?? shortcut.action.category ?? shortcut.definition.description ?? shortcut.id}
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={cn(
            "min-w-24 rounded-md border bg-muted px-2.5 py-1.5 text-center font-mono text-[11px]",
            recorder.isRecording && "border-primary bg-primary/10 text-primary",
            shortcut.disabled && "text-muted-foreground line-through",
          )}
          onClick={startRecording}
        >
          {recorder.isRecording
            ? (recorder.recordedLabel ?? "Press keys…")
            : shortcut.disabled
              ? "Disabled"
              : shortcut.displayLabel}
        </button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Record shortcut for ${shortcut.action.title}`}
          onClick={startRecording}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Disable shortcut for ${shortcut.action.title}`}
          disabled={shortcut.disabled}
          onClick={() => {
            keymap.setOverride(shortcut.definition, { type: "disable" });
            void keymap.flush();
          }}
        >
          <Trash2 />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Reset shortcut for ${shortcut.action.title}`}
          disabled={!hasOverride}
          onClick={() => {
            keymap.clearOverride(shortcut.definition);
            void keymap.flush();
          }}
        >
          <RotateCcw />
        </Button>
      </div>
    </div>
  );
};
