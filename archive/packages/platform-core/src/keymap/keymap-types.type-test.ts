import { createAction } from "../actions/action-definition";
import { createShortcut } from "./shortcut-definition";

const action = createAction<{ id: string }, void>({
  id: "action",
  title: "Action",
  handler() {},
});

/** Compile-only assertions for shortcut-bound action input. */
export const assertShortcutTypes = (): void => {
  createShortcut({
    id: "valid",
    action,
    hotkey: "Mod+K",
    input: { id: "cue" },
  });

  createShortcut({
    id: "invalid",
    action,
    hotkey: "Mod+L",
    // @ts-expect-error Shortcut input must match the action.
    input: {},
  });
};
