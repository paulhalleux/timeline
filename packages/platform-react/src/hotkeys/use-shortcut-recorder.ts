import { formatForDisplay, useHotkeyRecorder } from "@tanstack/react-hotkeys";

/** Options accepted by {@link useShortcutRecorder}. */
export interface UseShortcutRecorderOptions {
  /** Called after TanStack Hotkeys records a complete shortcut chord. */
  readonly onRecord: (hotkey: string) => void;
  /** Called when Escape cancels the active recording. */
  readonly onCancel?: () => void;
  /** Called when Backspace or Delete clears the active shortcut. */
  readonly onClear?: () => void;
}

/**
 * Records one platform-formatted shortcut chord with TanStack Hotkeys.
 *
 * @param options - Recording, cancellation, and clearing callbacks.
 * @returns Recording state and controls suitable for settings surfaces.
 */
export const useShortcutRecorder = (options: UseShortcutRecorderOptions) => {
  const recorder = useHotkeyRecorder({
    ...options,
    onRecord: (hotkey) => {
      if (hotkey.length > 0) options.onRecord(hotkey);
    },
  });

  return {
    ...recorder,
    recordedLabel: recorder.recordedHotkey ? formatForDisplay(recorder.recordedHotkey) : undefined,
  };
};
