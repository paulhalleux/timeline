# Custom features

Features written as a package outside `@timeline/core` writes them: with its public entry points
alone, which lint enforces. Their tests run against the built package.

| Feature                         | What it extends                                                             |
| ------------------------------- | --------------------------------------------------------------------------- |
| [Recordings](src/recordings.ts) | Types of tracks and items, with members of their definitions                |
| [Recurrence](src/recurrence.ts) | Items computed from others, for the range shown                             |
| [Search](src/search.ts)         | State and an option of its own, and which tracks and items are shown        |
| [Waterfall](src/waterfall.ts)   | A way of laying out overlapping items                                       |
| [Heartbeats](src/heartbeats.ts) | An effect, how far items in progress extend, track by track, and an overlay |
| [Beats](src/beats.ts)           | Times edits snap to, and a command run by a key                             |
| [Comments](src/comments.ts)     | State checked, reconciled with the records, and shown as markers            |

## The built-in features, outside the package

`pnpm externalize` copies every built-in feature and integration to `externalized/`, importing the
kernel from `@timeline/core/kernel`. `pnpm typecheck` compiles the copies: one that needs something
private does not compile. `pnpm test` runs the package's own tests of features on them.

## The package, as published

`pnpm check:package` packs `@timeline/core`, installs it in a folder out of the repository, and compiles
and tests the features above there.
