# `@ptl/platform-core`

`platform-core` is the framework-independent application platform. It owns
plugin definitions and lifecycle, dependency resolution, ownership, typed
contributions, actions, context, menus, keymaps, settings, and diagnostics.

It deliberately does not own React, DOM listeners, dock layout, subtitle
models, storage adapters, file dialogs, or rendering.

## Bootstrap

```ts
import { createPlatform } from "@ptl/platform-core";

const platform = createPlatform({
  plugins: [],
});

await platform.start();

try {
  // Use capability services and active plugin public APIs.
} finally {
  await platform.dispose();
}
```

`createPlatform()` is synchronous and does not execute plugin setup.
`start()` validates and activates the configured graph. `dispose()` releases
plugins in reverse dependency order. Multiple independent platform instances
can coexist; there is no global registry.

## Lifecycle

```text
idle -> starting -> ready -> disposing -> disposed
           |
           +-> failed -> disposing -> disposed
```

Concurrent `start()` and `dispose()` calls share their active promise.
Disposal is idempotent. A disposed platform cannot be started again.

## Package boundaries

| Layer         | Owns                                                                         | Does not own                    |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------- |
| Application   | Platform construction, plugin selection, adapters, UI mounting               | Platform internals              |
| Platform core | Plugin graph/runtime, capabilities, contributions, read-only resolved models | React, DOM, dock, domain models |
| UI adapters   | Subscriptions and rendering                                                  | Mutation of platform registries |

## Public versus private API

Public APIs are capability-oriented service interfaces, immutable definition
tokens, read-only models, and documented errors. Mutable maps, graph nodes,
runtime records, ownership stacks, and service store mutation are internal.

## Definition tokens

Static definitions are immutable tokens. Per-platform runtime state is stored
inside each platform instance and is never attached to definitions. This lets
the same plugin definition be activated independently in multiple platforms.

## Stores

Stores are used internally to expose observable read-only status and resolved
models. Service mutation remains behind capability methods.

## Extension points

Extension points are immutable typed tokens exposed by the plugin that owns the
contract. Dependent plugins contribute through their setup-scoped extension
service, so cleanup is automatic.

```ts
const exporters = createExtensionPoint<Exporter>({
  id: "subtitle.exporters",
  key: (exporter) => exporter.id,
  duplicates: "error",
  order: (exporter) => exporter.priority,
});

const subtitlePlugin = createPlugin({
  id: "subtitle",
  setup() {
    return { expose: { extensionPoints: { exporters } } };
  },
});

const srtPlugin = createPlugin({
  id: "subtitle.srt",
  dependencies: [subtitlePlugin] as const,
  setup({ dependencies, extensions }) {
    const subtitle = dependencies.get(subtitlePlugin);
    extensions.contribute(subtitle.extensionPoints.exporters, {
      id: "srt",
      title: "SubRip",
      priority: 10,
    });
    return { expose: {} };
  },
});
```

Consumers can read a frozen snapshot with `platform.extensions.getAll(point)`
or subscribe to the stable read-only store returned by
`platform.extensions.select(point)`. Duplicate policies support rejecting,
allowing, or temporarily replacing keyed values; removing a replacement
reveals the previous contribution again.

### Derived contributions

Setup-scoped extension services can project one extension point or store into
another point:

```ts
extensions.derive({
  id: "subtitle.exporter-menu-items",
  source: exporters,
  target: menuItems,
  key: (item) => item.id,
  derive: (values) =>
    values.map((exporter) => ({
      id: `subtitle.export.${exporter.id}`,
      title: `Export as ${exporter.title}`,
    })),
});
```

Keyed reconciliation preserves unchanged target contribution identity and
updates the resolved target in one transaction. Derivation failures retain the
previous valid target set and are exposed through the returned handle’s
read-only `error` store; the next source change retries automatically. Disposing
the handle removes its subscription and current targets atomically.

## Context

Context keys are typed, flattened facts used by platform conditions. Domain
state remains in domain stores and can be projected into context with an owned
binding.

```ts
const editorFocused = createContextKey({
  id: "editor.focused",
  defaultValue: false,
});

const selectedCueId = createContextKey<string | undefined>({
  id: "subtitle.selectedCueId",
  defaultValue: undefined,
});

const canSplitCue = and(editorFocused, notEquals(selectedCueId, undefined));

context.bind({
  key: selectedCueId,
  store: subtitleState,
  select: (state) => state.selectedCueId,
});
```

`platform.context.select(keyOrExpression)` returns a stable read-only store.
`batch()` coalesces all dependent key and expression notifications to their
final values. Expressions are immutable structural values rather than parsed
strings or opaque predicates.

## Actions

Actions are typed executable tokens shared by direct APIs and future menus,
keybindings, palettes, and toolbars. Registration binds the owning plugin’s
declared dependencies and automatically removes the action on disposal.

```ts
const splitCue = createAction<
  { cueId: string; time: number },
  { leftCueId: string; rightCueId: string }
>({
  id: "subtitle.splitCue",
  title: "Split cue",
  enabled: canSplitCue,
  handler({ input, dependencies, signal }) {
    return dependencies.get(subtitlePlugin).splitCue({
      ...input,
      signal,
    });
  },
});

setup({ actions }) {
  actions.register(splitCue);
  return { expose: { actions: { splitCue } } };
}

const result = await platform.actions.execute(splitCue, {
  cueId: "cue-42",
  time: 12_500,
});
```

`getState(action)` exposes reactive visible, enabled, and optional checked
state. Disabled actions reject before handler invocation. `start()` returns an
abortable execution handle; disposing the owner aborts all remaining
executions. Void-input actions can be executed without passing `undefined`.

## Menus

Menus are framework-neutral definition tokens. Plugins contribute action,
toggle, submenu, or explicit separator items through their setup-scoped menu
service.

```ts
const fileMenu = createMenuRoot({
  id: "main.file",
  title: "File",
  groupOrder: ["save", "export"],
});

const exportAsMenu = createMenu({
  id: "file.exportAs",
  title: "Export As",
});

menus.contribute(
  createActionMenuItem({
    id: "file.save",
    menu: fileMenu,
    action: saveAction,
    group: "save",
  }),
);

menus.contribute(
  createSubmenuMenuItem({
    id: "file.exportAs",
    menu: fileMenu,
    submenu: exportAsMenu,
    group: "export",
  }),
);
```

`platform.menus.select(menu)` exposes a resolved immutable tree with action
state, toggle state, nested visible children, sorted groups, and normalized
separators. `invoke(itemId)` resolves bound input at invocation time and
executes the action with a menu invocation source. Shortcut labels are omitted
until the keymap service provides the effective normalized binding.

Each menu also exposes a typed `menu.items` extension point. Generic derived
contributions can target it directly, so exporter or tool contributions can
produce menu items reactively without manual subscription code.

## Keymap and shortcuts

Shortcut definitions retain one TanStack Hotkeys-compatible expression. Core
does not parse keyboard events, expand per-operating-system maps, or format
modifier glyphs.

```ts
const subtitleEditorScope = createElementShortcutScope("subtitle.editor");

const splitCueShortcut = createShortcut({
  id: "subtitle.splitCue",
  action: splitCueAction,
  hotkey: "Mod+K",
  scope: subtitleEditorScope,
  when: canSplitCue,
  input: ({ context }) => ({
    cueId: context.get(selectedCueId),
    time: context.get(playheadTime),
  }),
});

keymap.register(splitCueShortcut);
```

The UI adapter attaches a `HotkeyAdapter` for normalization and display labels,
marks element-scope tokens active while their wrapper is mounted, and delegates
matching to TanStack Hotkeys. Core owns typed action invocation, overrides,
ownership, conservative conflict detection, and resolved adapter-facing models.
Only one active element may be registered for a scope token. Menu shortcut
labels update from the adapter’s formatter.

## Settings

Settings use typed value tokens arranged under owned pages and groups. Control
metadata is adapter-neutral and custom controls use renderer identifiers rather
than UI components.

```ts
const editorPage = createSettingsPage({
  id: "editor",
  title: "Editor",
});

const timingGroup = createSettingsGroup({
  id: "subtitle.timing",
  title: "Timing",
  page: editorPage,
});

const frameRate = createSetting({
  id: "subtitle.frameRate",
  title: "Default frame rate",
  group: timingGroup,
  defaultValue: 25,
  control: { type: "number", min: 1, max: 120 },
  validate(value) {
    if (typeof value !== "number" || value <= 0 || value > 120) {
      throw new Error("Invalid frame rate");
    }
    return value;
  },
});
```

`get`, `set`, `reset`, `isModified`, and `select` preserve the value type.
`selectModel()` exposes the visible nested hierarchy for a settings adapter.
Optional platform construction persistence stores explicit values only,
preserves unknown plugin values while dormant, validates them when definitions
return, and falls back to defaults without discarding invalid raw data. A page
with `renderer: "keymap-editor"` hosts the specialized keymap model rather than
representing shortcuts as ordinary string settings.

## Diagnostics and inspection

Diagnostics are structured active problems or historical events. Plugin setup
receives an owned reporter; active diagnostics disappear with their owner while
events remain until cleared.

```ts
diagnostics.report({
  id: "subtitle.exporters:missing",
  code: "missing-exporter",
  severity: "warning",
  source: "extensions",
  kind: "active",
  message: "No subtitle exporters are installed",
});
```

The root service supports immutable selection, source filtering, and explicit
clearing. Action failures, keymap conflicts, invalid persisted settings, and
plugin activation failures report diagnostics without swallowing operational
errors. Optional sinks receive committed diagnostics and are isolated from
runtime failures. `platform.inspect()` returns immutable platform status,
plugin dependency/status snapshots, and current diagnostics without exposing
mutable registries.

## Integrated fixture

`src/fixtures/document-platform` is the executable architecture example. Its
host `document` plugin owns document state, context projections, actions,
menus, shortcuts, settings, and importer/exporter extension points. Independent
Format A and Format B plugins depend on that public API and contribute format
capabilities and settings.

The fixture deliberately installs plugins in a non-dependency order. Platform
startup sorts them, activates the host first, then derives Export As menu items
from exporter contributions. Its runtime tests cover action-to-context-to-menu
propagation, keymap invocation, settings and shortcut persistence, disposal,
and instance isolation. Its compile-only test verifies dependency, extension,
action input, menu input, setting value, and context value inference.

Use this fixture as the first reference when adding a capability that crosses
multiple platform services. A feature is not integrated merely because its
isolated service has tests; the fixture should demonstrate the intended
composition boundary.

## Ownership and registration

Plugin setup receives owned service views. Every registration, contribution,
binding, derivation, execution, and diagnostic created through those views is
attached to the plugin owner and removed during rollback or disposal.

Definitions returned through `expose` are discovered after setup for dependent
plugins. A plugin that needs to use one of its own extension points or menus
during setup must register that definition explicitly first:

```ts
extensions.register(exporters);
extensions.register(exportMenu.items);
menus.register(exportMenu);

extensions.derive({
  id: "document.export-menu",
  source: exporters,
  target: exportMenu.items,
  derive: createExportItems,
});
```

Register a menu's item extension point before registering the menu because the
resolved menu subscribes to that point immediately.

## Persistence bootstrap

Settings and keymap persistence are opt-in construction capabilities. Start the
platform before hydration so definitions exist and persisted identifiers can be
validated against their typed tokens:

```ts
const platform = createPlatform({
  plugins,
  settingsPersistence: { adapter },
  keymapPersistence: { adapter },
});

await platform.start();
await Promise.all([platform.settings.hydrate(), platform.keymap.hydrate()]);
```

Unknown identifiers remain dormant in persisted data. This preserves user
configuration while a plugin is temporarily absent. Call `flush()` at an
application-defined durability boundary rather than coupling storage writes to
every mutation.

## Architectural guardrails

- Do not attach runtime state to definition tokens or module globals.
- Do not expose mutable registries, writable stores, or ownership internals.
- Do not let plugins discover undeclared dependencies by identifier.
- Do not parse DOM events, render controls, or select a storage backend in core.
- Do not represent domain state as context keys; project only flattened facts.
- Do not mutate resolved menu, settings, keymap, or diagnostics snapshots.
- Do not manually subscribe to one extension point merely to mirror another;
  use owned derived contributions.
- Do not swallow setup, action, validation, or disposal failures. Report
  diagnostics while preserving the operational error.

## Non-goals

- UI framework integration
- Browser or Node backend selection
- Application-specific scopes or business workflows
- Compatibility with earlier proof-of-concept registries
