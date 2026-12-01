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
- [Implementation plan](docs/implementation-plan.md): the brief, and the phases ahead.
- [Custom features](examples/custom-features/README.md): features written outside the package.

The previous implementation is kept, as it was, in [`archive/`](archive).

## Development

Requires Node 24 (see `.nvmrc`) and pnpm.

```bash
pnpm install
pnpm check
```

`pnpm dev` runs the Gantt example; `pnpm --filter @timeline/example-live-monitor dev` and
`pnpm --filter @timeline/example-ingest-scheduler dev` the live ones. `pnpm bench` measures the engine.
