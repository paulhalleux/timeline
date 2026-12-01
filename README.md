# Timeline

A headless, feature-based TypeScript engine for time-based interfaces: Gantt charts, execution
monitoring, media editors, recorder schedules, resource calendars.

| Package           | Purpose                                                                          |
| ----------------- | -------------------------------------------------------------------------------- |
| `@timeline/core`  | The engine: records, features, time, layout. Runs without a framework or the DOM |
| `@timeline/react` | Thin React bindings                                                              |
| `@timeline/ui`    | Reference DOM renderer, private, built on the public contracts alone             |

```ts
import { createTimeline, standardTimelineFeatures } from "@timeline/core";

const timeline = createTimeline({
  features: standardTimelineFeatures(),
  tracks: [{ id: "build", type: "track", data: { label: "Build" } }],
  items: [{ id: "compile", type: "interval", trackId: "build", data: { start: 0, end: 20 } }],
});

timeline.zoomTo({ start: 0, end: 100 });
timeline.selectItem("compile");
```

- [Architecture](docs/architecture.md): how features contribute, and what was decided on the way.
- [Extending](docs/extending.md): presets, and how to write features.
- [Implementation plan](docs/implementation-plan.md): the brief, and the phases ahead.
- [Custom features](examples/custom-features/README.md): features written outside the package.

The previous implementation is kept, as it was, in [`archive/`](archive).

## Development

Requires Node 24 (see `.nvmrc`) and pnpm.

```bash
pnpm install
pnpm check
```

`pnpm dev` runs the Gantt example. `pnpm bench` measures the engine.

| Example                                                     | Shows                                                           |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| [gantt](examples/gantt/src/app.tsx)                         | Overlap policies, nesting, summaries, 100,000 items edited      |
| [live-monitor](examples/live-monitor/src/app.tsx)           | Live executions, what is not observed yet, replay               |
| [ingest-scheduler](examples/ingest-scheduler/src/app.tsx)   | Recorders, reservations edited with a server that decides       |
| [media-editor](examples/media-editor/src/app.tsx)           | Frames, clips trimmed and split, an external player, history    |
| [resource-calendar](examples/resource-calendar/src/app.tsx) | Rooms in their time zones, groups, recurrence, commands, copies |
| [custom-features](examples/custom-features/README.md)       | Features outside the package, and the built-in ones copied out  |

Run one with `pnpm --filter @timeline/example-<name> dev`.
