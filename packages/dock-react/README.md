# `@ptl/dock-react`

React rendering and dnd-kit integration for `@ptl/dock-core`.

Install `dockReactPlugin` beside `dockPlugin`, contribute typed tool/workspace
renderers, and render `<DockRoot />` inside `PlatformProvider`.

The shell reads only `dock.runtime.resolved`, renders the two toolbars, six
semantic placements, and central workspace, then translates dnd-kit drag
results back into validated Dock commands. Drag previews and DOM focus targets
remain adapter-local.
