# `@ptl/platform-react`

React bindings for one `@ptl/platform-core` instance.

```tsx
<PlatformProvider platform={platform}>
  <HotkeysProvider>
    <App />
  </HotkeysProvider>
</PlatformProvider>
```

TanStack Hotkeys is the only keyboard matcher and resolves `Mod` for the active
platform. Registrations delegate to `platform.keymap.invoke()`, so action input
is resolved at event time.

Element scopes use core tokens:

```tsx
<ShortcutScopeElement scope={editorScope} as="section" tabIndex={-1}>
  <Editor />
</ShortcutScopeElement>
```

`useShortcutScopeRef()` supports components that already own their root. Scope
registries are isolated per provider tree, tolerate Strict Mode cleanup, and
never store DOM elements in platform core.
