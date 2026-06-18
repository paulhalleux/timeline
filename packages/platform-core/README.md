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

## Non-goals

- UI framework integration
- Browser or Node backend selection
- Application-specific scopes or business workflows
- Compatibility with earlier proof-of-concept registries
