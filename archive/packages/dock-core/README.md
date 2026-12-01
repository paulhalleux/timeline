# `@ptl/dock-core`

`dock-core` is the framework-independent Dock plugin and model layer. It owns
typed tool and workspace definitions, the six stable tool placements,
constraints, canonical runtime state, commands, persistence, and immutable
adapter-facing models.

It does not own React components, DOM focus, CSS, dnd-kit sensors, pointer
coordinates, drag overlays, or hit testing. Those belong in `@ptl/dock-react`.

## Bootstrap

```ts
import { dockPlugin } from "@ptl/dock-core";
import { createPlatform } from "@ptl/platform-core";

const platform = createPlatform({
  plugins: [dockPlugin],
});

await platform.start();
```

Dock is built-in architecturally but remains an explicit platform plugin.
Feature plugins declare it as a dependency and contribute definitions through
its typed extension points.

## Contributions

```ts
const timelineTool = createTool({
  id: "subtitle.timeline",
  title: "Timeline",
  defaultPlacement: "bottom-left",
  allowedPlacements: ["left-bottom", "right-bottom", "bottom-left", "bottom-right"],
});

const timelinePlugin = createPlugin({
  id: "subtitle.timeline",
  dependencies: [dockPlugin] as const,
  setup({ dependencies, extensions }) {
    const dock = dependencies.get(dockPlugin);
    extensions.contribute(dock.tools, timelineTool);
    return { expose: { tool: timelineTool } };
  },
});
```

Central content uses `createWorkspace()` and `dock.workspaces`; it is never
modeled as a seventh tool placement.

## Placement boundary

The only tool placements are `left-top`, `left-bottom`, `right-top`,
`right-bottom`, `bottom-left`, and `bottom-right`. They are semantic slots,
not arbitrary layout-tree coordinates.

Static constraints are validated when definitions are created. Runtime commands
must validate movement, resizing, toggling, and hiding again. React adapters
render immutable models and issue commands; they never mutate Dock state.

## Runtime commands

Tool handles preserve local state while a panel is toggled off or hidden:

```ts
const timeline = dock.runtime.tools.get(timelineTool);

await timeline.show();
await timeline.toggle();
await timeline.hide();
await timeline.restore();
await timeline.move("right-bottom");
```

All handle methods delegate to the same validated command engine exposed as
`dock.runtime.tools.execute()`. A hidden tool remains contributed and
restorable. Focusing first shows and activates a panel, emits an adapter focus
request, and changes `focused` only after `confirmFocus()`.

The canonical layout always contains all six tool placement records and a
separate central workspace layout. Each placement has at most one active panel.
Movement, reorder, visibility, active-panel changes, size normalization, and
revision updates commit through one store notification.

`validateDockLayout()` reports duplicate tools, disallowed placements, invalid
active panels, constrained sizes, stale workspace tabs, and missing focus
targets. `normalizeDockLayout()` recovers a complete six-placement layout from
stale persisted state. Toolbar models are derived from runtime state and add a
single dotted hidden-tools marker per side when needed.

## Focus boundary

`dock.runtime.adapter.request` combines tool and workspace focus requests.
Rendering adapters focus the mounted root and resolve the request; core marks a
target focused only after success. Captured focus and blur events can also be
reported through the adapter bridge.

Hiding or removing a focused tool falls back to the active workspace. Moving a
focused tool emits a new request after its placement changes. Ephemeral recent
focus history is exposed for deterministic adapter behavior and is not
persisted.

Dock projects global context keys for active/focused tools and workspaces. Each
tool definition also owns typed `panelVisible`, `active`, `focused`, and
`hidden` context keys for actions and shortcuts.

## Generated actions and menus

Every tool receives per-platform `show`, `toggle`, `hide`, `restore`, `focus`,
and typed `move` actions through its runtime handle. Dock derives View → Panels
toggle items automatically; hidden tools stay listed there and invoking one
restores and shows it.

Left and right hidden-panel menus react to both hidden state and the tool's
current toolbar side. Generated items and context menus reference the same
actions and commands used by direct handles, so no interaction surface owns
private mutation behavior.

## Resolved rendering model

`dock.runtime.resolved` contains everything a renderer needs: grouped left and
right toolbars, all six placements, one active panel per placement, renderer
identities, context menus, semantic drag capabilities, central workspace tabs,
hidden restore menus, constraints, and confirmed focus.

The model contains no writable stores, React components, DOM measurements, or
dnd-kit event types. Unchanged workspace models retain their identity when only
tool state changes.

## Shared dimensions

Core stores `leftWidth`, `rightWidth`, `bottomHeight`, and `bottomSplit`.
Resizing either placement on a side updates the shared side width; bottom tools
share one height. Constraints aggregate across active tools using the most
restrictive valid range, interactive sizes clamp, and non-finite values or
non-resizable active tools reject before mutation.

The adapter supplies logical pixel sizes and split ratios. Pointer capture,
gesture deltas, container measurements, and collapse animations remain outside
core.
