/** What is read of a key pressed, such as of a DOM event. */
export interface KeyInput {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/** A key that runs a command, such as `"Mod+Shift+Z"`; `Mod` is Ctrl or Cmd. */
export type KeyBinding = string;

/**
 * @param binding - A key that runs a command.
 * @param input - A key pressed.
 * @returns Whether it is that key. Shift is told apart from its absence for letters and named keys alone:
 * it may be how a sign is typed.
 */
export const matchesKey = (binding: KeyBinding, input: KeyInput): boolean => {
  // The key itself may be a plus.
  const parts = binding.split(/\+(?!$)/);
  const key = (parts.at(-1) ?? "").toLowerCase();
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()));
  const isSign = key.length === 1 && key.toLowerCase() === key.toUpperCase();

  return (
    input.key.toLowerCase() === (key === "space" ? " " : key) &&
    modifiers.has("mod") === (input.ctrlKey || input.metaKey) &&
    modifiers.has("alt") === input.altKey &&
    (isSign || modifiers.has("shift") === input.shiftKey)
  );
};
