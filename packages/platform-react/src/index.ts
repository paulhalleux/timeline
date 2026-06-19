export { PlatformProvider, usePlatform } from "./platform/platform-context";
export { HotkeysProvider } from "./hotkeys/hotkeys-provider";
export { ShortcutScopeElement } from "./hotkeys/shortcut-scope-element";
export { useShortcutScopeRef } from "./hotkeys/use-shortcut-scope-ref";
export {
  useShortcutRecorder,
  type UseShortcutRecorderOptions,
} from "./hotkeys/use-shortcut-recorder";
export {
  createShortcutScopeRegistry,
  type ShortcutScopeRegistry,
} from "./hotkeys/shortcut-scope-registry";
