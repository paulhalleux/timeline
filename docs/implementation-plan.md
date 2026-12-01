# Timeline — architecture and implementation brief

> Standalone, headless, feature-based TypeScript library for building time-based interfaces.
>
> Status: proposed architecture. Code examples are design drafts, not an already implemented or tested API. Package names are working names.

## 1. Product vision

Build a reusable temporal engine, not a configurable Gantt widget. The same core should support Gantt charts, execution monitoring, video and audio editors, live ingest and recorder schedules, resource calendars, annotations, and animation timelines.

Take inspiration from TanStack's headless, composable, strongly typed library design: a stable instance, explicit feature composition, controlled state, memoized model getters, and thin framework adapters. The library must be usable without React, a browser, a backend, or a particular design system. A consumer should be able to define its own track types, item types, behavior, presentation, and policies without modifying the kernel.

### Goals

- Small core with a public extension surface shared by built-in and third-party features.
- Typed per-instance APIs, options, state, track and item definitions inferred from installed features.
- One coordinate system supporting points, finite intervals, ongoing intervals, and domain-specific temporal entities.
- Nested tracks, expansion, flexible overlap layout, selection, markers, zoom, panning, scrolling, and virtualization.
- Read-only observation as well as controlled editing, with extensible operations and constraints.
- Accurate handling of elapsed time, absolute time, integer frames, timecode, and live clocks.
- Consumers own rendering, domain data, network requests and persistence policy.
- Good defaults and presets, with independently usable pure utilities.

### Non-goals

The library is not a workflow runtime, project planner, media decoder, video compositor, recurrence database, recording service, or scheduling backend. It does not interpret business statuses, invent missing execution history, or manage HTTP polling. It does not depend on a specific rendering library. Do not build all optional features in the initial release.

## 2. Package organization

Use a new repository and a small pnpm TypeScript monorepo. The suggested names below are placeholders; the project is independent and is not an official TanStack package.

```text
packages/
  timeline-core/
    src/
      index.ts
      core/
        timeline.ts
        types.ts
        definitions.ts
        features.ts
        state.ts
        models.ts
        mutations.ts
        changes.ts
        index.ts
      time/
        range.ts
        scale.ts
        ticks.ts
        adapters.ts
      features/
        intervals.ts
        points.ts
        viewport.ts
        hierarchy.ts
        expansion.ts
        layout/
          feature.ts
          overlap.ts
          lanes.ts
          policies.ts
        selection.ts
        markers.ts
        overlays.ts
        virtualization.ts
      presets.ts
    test/
  react-timeline/
    src/
      use-timeline.ts
      use-timeline-selector.ts
      context.tsx
      interactions/
      index.ts
    test/
  timeline-ui/                 # optional reference DOM renderer, after headless MVP
    src/
      timeline.tsx
      track-header.tsx
      time-axis.tsx
      item.tsx
      styles.css
examples/
  gantt/
  live-monitor/
  ingest-scheduler/
  media-editor/
  resource-calendar/
  custom-features/
docs/
```

Start with `timeline-core`, `react-timeline`, and a Gantt example. A reference renderer may initially live in examples, then graduate to `timeline-ui` once its interfaces are stable. Add other framework adapters and media/timecode packages only if real use cases warrant them. Keep one package for core and built-ins, with a kernel-only public entry point (`@timeline/core/kernel`) and convenient root exports (`@timeline/core`). No built-in may use private implementation details unavailable through the public extension surface.

```mermaid
flowchart TD
  A[Applications] --> U[Optional reference UI]
  A --> R[React adapter]
  U --> R
  R --> C[Timeline core]
  A --> C
  B[Built-in features] --> K[Public kernel contracts]
  X[Consumer features] --> K
  K --> C
```

## 3. Core responsibilities

The kernel owns mechanisms: typed identities, track/item registry, immutable records, atomic updates, feature installation, state slices, change journals, subscriptions, and derived model primitives. It should know how to resolve a temporal extent through an installed definition, not how a recording or clip works.

Keep these intrinsic invariants small:

| Invariant | Owner |
|---|---|
| Unique track and item IDs within an instance | Kernel |
| Items reference an existing track | Kernel |
| Installed definitions are known and immutable for the instance lifetime | Kernel |
| Record and feature state writes are atomic | Kernel |
| Finite coordinates and nonnegative finite extents | Temporal extent contract |
| Parent cycles, allowed child types | Hierarchy feature |
| Overlap, capacity and media compatibility | Feature-owned constraints |
| What a collapsed track shows | Expansion and aggregation features |
| Whether an item can move or resize | Editing feature and item operation handlers |
| Whether a state slice is persisted or undoable | Owning state descriptor |

Do not make every domain concept a special field in the kernel. A track's height, parent, lock, mute, availability, and pinning are not mandatory properties of every track. A point or interval is not a privileged type: built-ins use the same definition registry as a custom clip.

## 4. Data and identity model

Use immutable typed records as the initial public model. Applications can keep their existing domain data in `data` and use adapters to normalize external sources. Do not force them to use a proprietary business schema. A data-accessor integration can be added later if mapping becomes a genuine integration cost; do not maintain two competing authoritative data models in the MVP.

```ts
/** An identified row of temporal entities. */
export interface TimelineTrack<Type extends string = string, Data = unknown> {
  readonly id: string;
  readonly type: Type;
  readonly data: Data;
}

/** An identified temporal entity belonging to one track. */
export interface TimelineItem<Type extends string = string, Data = unknown> {
  readonly id: string;
  readonly type: Type;
  readonly trackId: string;
  readonly data: Data;
}

/** A finite, non-empty viewport range in the instance's time unit. */
export interface TimeRange {
  readonly start: number;
  readonly end: number;
}

/** The temporal extent a definition exposes for layout and queries. */
export type TemporalExtent =
  | { readonly kind: "point"; readonly time: number }
  | { readonly kind: "interval"; readonly start: number; readonly end: number }
  | { readonly kind: "open"; readonly start: number };
```

Use stable IDs across reordering, movement and resizing. Item IDs are unique across the instance, not merely within one track. Never use array indices as IDs. Open items do not store `Infinity`, and a point is explicitly distinct from an interval of zero duration. Global markers and playheads can be separate feature-owned entities, rather than inventing a fake track to satisfy item ownership.

### Example domain records

```ts
const tracks = [
  { id: "v1", type: "video", data: { name: "Video 1" } },
  { id: "a1", type: "audio", data: { name: "Audio 1" } },
] as const;

const items = [
  {
    id: "clip-1",
    type: "clip",
    trackId: "v1",
    data: {
      assetId: "asset-123",
      position: 100,
      duration: 250,
      sourceOffset: 50,
    },
  },
] as const;
```

For externally owned records, preserve the payload and replace only changed records on refresh. Keep stable references for unchanged records when possible.

## 5. Item types and track types are feature contributions

Feature definitions should contribute item and track types, plus the typed metadata understood by other installed capabilities. No global declaration merging is required to add an application-specific type.

```ts
/** Defines how a temporal entity is interpreted, independent of rendering. */
export interface ItemTypeDefinition<Data, Context> {
  /** Optional synchronous runtime validation of the payload. */
  readonly schema?: StandardSchemaV1<unknown, Data>;

  /** Resolves the temporal extent from the item and an immutable read context. */
  readonly getExtent: (
    item: TimelineItem<string, Data>,
    context: Context,
  ) => TemporalExtent;
}

/** Defines a track payload; installed features may extend its definition. */
export interface TrackTypeDefinition<Data> {
  readonly schema?: StandardSchemaV1<unknown, Data>;
}
```

`StandardSchemaV1` here denotes the Standard Schema contract, or an equivalent minimal synchronous schema abstraction. Avoid requiring a concrete validation library. Asynchronous parsing belongs at the application boundary, not inside atomic edits.

```ts
interface IntervalData {
  readonly start: number;
  readonly end: number;
  readonly label?: string;
}

export const intervalsFeature = defineTimelineFeature({
  name: "intervals",
  itemTypes: {
    interval: defineItemType<IntervalData>({
      getExtent: ({ data }) => ({
        kind: "interval",
        start: data.start,
        end: data.end,
      }),
    }),
  },
});

export const pointsFeature = defineTimelineFeature({
  name: "points",
  itemTypes: {
    point: defineItemType<{ time: number }>({
      getExtent: ({ data }) => ({ kind: "point", time: data.time }),
    }),
  },
});
```

A third-party recording feature is no different:

```ts
interface RecordingData {
  readonly recordingId: string;
  readonly startedAt: number;
  readonly stoppedAt?: number;
}

export const recordingFeature = defineTimelineFeature({
  name: "recordings",
  trackTypes: {
    recorder: defineTrackType<{ name: string; channels: number }>(),
  },
  itemTypes: {
    recording: defineItemType<RecordingData>({
      getExtent: ({ data }) => data.stoppedAt === undefined
        ? { kind: "open", start: data.startedAt }
        : { kind: "interval", start: data.startedAt, end: data.stoppedAt },
    }),
  },
});
```

The live feature supplies the observation horizon used to draw an open interval; the recording definition must not read `Date.now()` when asked for its extent. This keeps models deterministic and testable.

### Definition extensions

Other capabilities can add fields to item and track definitions. The kernel merges their typed declaration contracts but does not interpret the fields. Example:

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    recordings: recordingFeature,
  }),
  trackTypes: {
    recorder: {
      // Extensions contributed by the corresponding installed features.
      accepts: ["recording"],
      overlap: { mode: "share" },
      sizing: { initialHeight: 72, minHeight: 32 },
      pinnable: true,
    },
  },
  tracks,
  items,
});
```

Here `trackTypes` configures installed definitions; it does not silently replace their owners or validation. Reject duplicate definition names and accidental overwrites. Type-check invalid fields against the installed feature map. For data-specific extension callbacks, preserve the inferred payload for the named definition rather than widening all callbacks to `unknown`.

## 6. Per-instance feature system

A feature can contribute types, default options, state, model getters, instance methods, definition extensions, and lifecycle hooks. Optional capabilities own their own option contributions. A feature must not need to modify the kernel to register an ordinary item type or semantic operation.

Conceptual type shape (not a complete implementation of the inference machinery):

```ts
export interface FeatureTypes {
  options?: object;
  state?: object;
  api?: object;
  itemTypes?: object;
  trackTypes?: object;
  itemDefinition?: object;
  trackDefinition?: object;
}

export interface TimelineFeature<T extends FeatureTypes = FeatureTypes> {
  readonly name: string;
  readonly dependencies?: readonly TimelineFeature[];
  readonly types?: T;
  // Definition registrations, state descriptors and typed lifecycle hooks.
}
```

Prefer a single grouped type contract over growing positional generic parameter lists. `defineTimelineFeature()` should infer literal type keys, state and API shapes. Helper functions such as `featureOptions<T>()` can declare type-only information where inference cannot do so. Do not require users to specify the entire instance type recursively in a feature.

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    viewport: viewportFeature,
    hierarchy: hierarchyFeature,
    expansion: expansionFeature,
    intervals: intervalsFeature,
    selection: selectionFeature,
  }),
  tracks: initialTracks,
  items: initialItems,
});

timeline.zoomTo({ start: 0, end: 100 });
timeline.toggleTrackExpanded("production");
timeline.selectItem("interval-1");
// @ts-expect-error — editing capability not installed.
timeline.splitItem("interval-1", 50);
```

### Installation and contribution rules

- Features are installed once. Reject duplicate names, APIs, definition keys, and state ownership conflicts. Do not allow `setOptions` to swap features at runtime.
- Explicit dependencies must be satisfied. Keep deterministic installation order and helpful dependency errors. Presets are plain feature maps, not a second runtime abstraction.
- Contributions can be static values or functions of resolved options. A feature may consume contributions from declared dependents; document resolution order. Detect conflicts at the owner of the contributed option.
- Validators and transforms compose in explicit order; item types and operation handlers require unique ownership; named commands may have documented explicit overrides. Never blindly merge arbitrary arrays and maps without semantics.
- Use a public disposal registration API (`context.onDispose(cleanup)`). Clean up on partial initialization failure and normal disposal in reverse order. No hidden effects during React render.
- Built-ins must import only public kernel contracts and explicitly declared capability dependencies. Add lint rules and an external consumer compile test.

## 7. State, updates and ownership

Separate the actual temporal document, UI session, external clock, and transient gestures. Do not record each tick or drag frame as a document edit.

| State | Examples | Default ownership |
|---|---|---|
| Content | Tracks, items, item data, hierarchy | Application or internal document |
| View | Range, expansion, sizing, pinning | Per timeline instance or controlled |
| Session | Selection, focus, active gesture | Per instance |
| External | Clock, observed horizon, playback position | Application or clock feature |
| Computed | Layout, visible items, aggregation | Derived, never persisted |

```ts
/** A state slice declaration owned by one feature. */
export interface FeatureStateDefinition<T> {
  readonly initial: () => T;
  readonly scope: "content" | "view" | "session";
  readonly persistent?: boolean;
  readonly history?: boolean;
  readonly schema?: StandardSchemaV1<unknown, T>;
}
```

A state schema should be enforced for all writes, initialization and replay, not only serialization. Default replay semantics replace the slice; domain-aware merging must be explicitly opted in. Avoid shape-based guessing for ordered arrays or records.

```ts
const timeline = createTimeline({
  tracks,
  items,
  features: standardTimelineFeatures(),
  initialState: {
    range: { start: 0, end: 1000 },
    expanded: { production: true },
  },
  state: {
    selection: externallySelectedItems,
  },
  onSelectionChange: setSelectedItems,
});
```

For an internally owned slice, a setter commits a new value. For a controlled slice, it emits a proposed value/updater to the owner, and the next externally supplied value is authoritative. Controlled content editing must similarly either emit one atomic proposal or use an internally owned document; do not maintain two writable copies. A controlled owner rejecting an update must not produce a fake successful commit or history entry. Changing ownership mid-lifetime should be unsupported initially.

### Atomic semantic edits

```ts
/** Executes a synchronous edit, committing all changes or none. */
const result = timeline.update((draft) => {
  const item = draft.getItem("clip-1");
  if (!item) throw new Error("Missing item");
  draft.updateItem(item.id, { trackId: "video-2" });
  return item.id;
}, { label: "Move clip" });
```

Expose a read-only change journal and transaction-local read context. Semantic operations and model queries must work against the current draft. All writes follow the same ownership and validation rules. Feature reconciliation, when needed, is deterministic and idempotent, with bounded convergence and explicit failure. Final constraints check the reconciled state before publication. Undo/replay must restore recorded changes without accidentally recomputing different domain edits; structural invariants still apply. No nested independent transactions, asynchronous recipes or externally visible side effects during dry runs.

This mechanism can be introduced when editing is added; the initial read-only core needs only immutable data replacement, state updates and subscriptions. Do not design a collaboration protocol or elaborate patch system before it is needed.

## 8. Headless instance and React API

```ts
const timeline = createTimeline({
  tracks,
  items,
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    ...liveTimelineFeatures(),
    recordings: recordingFeature,
  }),
  timeAdapter: epochMilliseconds(),
});

timeline.getTracks();
timeline.getItems();
timeline.getTrack("recorder-1");
timeline.getTrackItems("recorder-1");
timeline.getItemExtent("recording-1");
timeline.getVisibleTrackModel();
timeline.getVisibleItemModel();
const unsubscribe = timeline.subscribe(listener);
// When the owner releases the instance:
unsubscribe();
timeline.dispose();
```

React should be a thin binding around a stable headless instance.

```tsx
function Schedule({ tracks, items }: ScheduleProps) {
  const timeline = useTimeline({
    tracks,
    items,
    features: standardTimelineFeatures(),
    timeAdapter: epochMilliseconds(),
  });
  const model = useTimelineSelector(timeline, t => t.getVisibleModel());

  return <MyScheduleRenderer timeline={timeline} model={model} />;
}
```

Use a small reactive primitive (evaluate TanStack Store for the implementation). Selectors must have stable results when dependencies are unchanged. Keep framework lifecycle and DOM measurements outside the core. Hook construction must be side-effect-free, activation and cleanup must work in React Strict Mode, and externally owned instances must not be disposed by a non-owning component.

The hook's mutable options update records and runtime settings without recreating the instance. Identity-changing definitions/features require an explicitly new instance. Preserve scrolling, expansion and selection across data refreshes; prune references to actually removed entities through the owning capability.

## 9. Time and coordinate system

Time is not necessarily milliseconds. Use a single linear numeric coordinate domain per instance. Declare the unit and origin explicitly. All calculations, item extents, viewport bounds, markers, and snapping candidates use that domain. Do not mix units in the same instance.

```ts
/** Converts temporal coordinates into horizontal plot coordinates and back. */
export interface TimeScale {
  readonly range: TimeRange;
  readonly width: number;
  toX(time: number): number;
  toTime(x: number): number;
}

/** Defines time presentation and optional domain-specific quantization. */
export interface TimeAdapter {
  readonly unit: string;
  format(time: number): string;
  formatDuration(duration: number): string;
  getTicks(range: TimeRange, maxCount: number): readonly TimeTick[];
  quantize?(time: number): number;
}

/** A labeled major or minor time-axis tick. */
export interface TimeTick {
  readonly time: number;
  readonly label: string;
  readonly level: "major" | "minor";
}
```

For a linear scale, `x = (time - start) * width / (end - start)`. Validate finite bounds, positive width and positive duration. Provide inverse conversion, fit-to-range, pan, anchor-preserving zoom and clamping as pure utilities. No implicit millisecond minimum duration. Defaults such as empty-range extent and minimum zoom come from the adapter or explicit configuration.

| Application | Coordinates | Display |
|---|---|---|
| Gantt / execution | Elapsed milliseconds | Seconds/minutes/hours |
| Calendar | Epoch milliseconds | Local date, time and time zone |
| Recorder | Epoch milliseconds or integer ticks | Wall clock, recording duration |
| Media editor | Integer frames or integer media ticks | Frame count or timecode |
| Animation | Seconds or ticks | Fractional seconds |

```ts
const mediaTimeline = createTimeline({
  features: standardTimelineFeatures(),
  tracks,
  items,
  timeAdapter: createFrameAdapter({
    frameRate: { numerator: 30000, denominator: 1001 },
    dropFrame: true,
  }),
});
```

Use integer frame indices or integer ticks when exact frame boundaries matter, and rational frame-rate metadata for conversion. Drop-frame timecode is a numbering convention, not omitted media frames. Time zones and DST affect calendar tick generation and labels; a calendar day is not always 86,400,000 milliseconds. The MVP uses continuous linear time; discontinuous scales (compressed nights/weekends), nonlinear or multi-axis displays need explicit later designs, not overloaded time formatting.

## 10. Derived model pipeline

Use memoized model getters with explicit dependencies. A model is an immutable derived representation, not a second source of truth. Include model identity/version dependencies where the same instance may be read from a draft.

```mermaid
flowchart TD
  A[Tracks and items] --> B[Base indexed model]
  B --> C[Filter and sort]
  C --> D[Hierarchy and grouping]
  D --> E[Expansion]
  E --> F[Collapsed-track aggregation]
  F --> G[Lane arrangement and row geometry]
  G --> H[Visible time and vertical window]
  I[Viewport scale] --> H
  H --> J[Presentation model]
  K[Markers and overlays] --> J
  J --> L[Renderer]
```

Optional features contribute transforms to a small number of documented model stages, or provide their own memoized model getters consumed by another capability. Do not create a new lifecycle hook for every possible transform. Avoid an unrestricted middleware chain: each stage has a defined input, output, ownership and ordering. A missing stage is an identity transformation. Track and item geometry must be independent of cursor movement and tooltip state.

```ts
/** A cached derivation whose output depends solely on the resolved inputs. */
const getLaneModel = defineModel({
  deps: reader => [
    reader.getExpandedTrackModel(),
    reader.getPresentedItemModel(),
    reader.getLayoutOptions(),
  ] as const,
  compute: ([tracks, items, options]) =>
    arrangeTracks(tracks, items, options),
});
```

Expose indexed reads (`itemsByTrack`, `tracksById`, `itemsById`), resolved extents, ordered tracks, effective/visible items and layout rectangles. Cache extent extraction when item data and definition options are unchanged. Resolve contributed extents only once per relevant model computation. Do not make a viewport pan recompute every overlap lane.

## 11. Track hierarchy, expansion and grouping

Hierarchy owns parent/child relationships. Expansion owns visible descendants. Grouping constructs derived tracks from application data. They are separate capabilities because a flat schedule can still be grouped, and a collapsed row can present aggregates without changing stored items.

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    grouping: groupingFeature,
    aggregation: aggregationFeature,
  }),
  tracks,
  items,
  getTrackParent: track => track.data.parentId,
  initialState: { expanded: { production: true } },
});

timeline.expandTrack("production");
timeline.collapseTrack("production");
timeline.toggleTrackExpanded("production");
timeline.expandAll();
timeline.collapseAll();
```

`getTrackParent` is a hierarchy-owned option; use a typed callback or a hierarchy-owned state slice rather than requiring every track record to contain a parent field. Reject unknown parents/cycles on authored edits. For read-only imports, report invalid relations and present repairable flat records when safe.

Expansion must not mutate hierarchy or destroy selection. If selection becomes hidden, preserve its identity and expose its visible ancestor. Hidden descendants remain queryable. Define default expansion policy (all, none, or explicit IDs). Support controlled `expanded` state, keyboard expand/collapse, and nested expansion state preservation. Pinned rows, sorting and filters need deterministic ordering relative to grouping and hierarchy; pinning an entire group vs individual descendants is an explicit policy.

## 12. Collapsed-track presentation

A collapsed group is not necessarily an empty row. The aggregation feature may contribute presentation-only items or summaries from descendants.

| Policy | Meaning |
|---|---|
| Hidden | Hide descendant items entirely |
| Extent | Display their combined minimum start and maximum end |
| Union | Display only occupied ranges, preserving gaps |
| Overlay | Project child items onto the parent row |
| Density | Display concurrent activity by time bin |
| Custom | Domain-defined presentation, e.g. condensed waveform |

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    aggregation: aggregationFeature,
  }),
  tracks,
  items,
  aggregationStrategies: {
    union: unionAggregation,
    density: densityAggregation,
  },
  getTrackAggregation: track => track.data.summaryMode ?? "union",
});
```

Derived aggregates have namespaced stable IDs, provenance (source track and item IDs), explicit interaction behavior, and no document mutation APIs. Decide whether the parent shows its own items as well as a summary; default to keeping parent-owned items and separately drawing aggregates. Density bins may be viewport-dependent; keep them downstream of structural arrangement where possible. Never use a summary as input to persistence, edit constraints, or a second aggregation pass unless explicitly requested.

## 13. Overlap and lane policies — a central capability

Different timelines need radically different handling of items occupying the same time range. Overlap is not a single Boolean or a single stacking algorithm. Separate **layout policy**, **height allocation**, **paint order**, and **edit constraints**.

### 13.1 Visual modes

Given intervals A=[0, 60), B=[20, 85), C=[45, 70), D=[90, 120), consider a track with a nominal height of 60 px. A, B and C overlap; D is disconnected from that overlap component.

```text
Full overlay (all items occupy the same vertical area)
     AAAAAAAAAAAA
         BBBBBBBBBBBBB
              CCCCC
                      DDDDDD
     (paint order determines what is visible at intersections)

Stack / grow (three 60px lanes in the overlapping component)
  0  AAAAAAAAAAAA          DDDDDD
 60      BBBBBBBBBBBBB
120           CCCCC
     row grows to 180px, ignoring gaps/padding

Share fixed height (three 20px lanes inside one 60px track)
  0  AAAAAAAAAAAA          DDDDDD
 20      BBBBBBBBBBBBB
 40           CCCCC
     row stays at 60px, ignoring gaps/padding

Share by overlap component (D can use full height)
  0  AAAAAAAAAAAA          DDDDDD
 20      BBBBBBBBBBBBB      DDDDDD
 40           CCCCC         DDDDDD
     row stays at 60px; disconnected components use their own lane count
```

| Mode | Geometry | Appropriate use |
|---|---|---|
| `overlay` | Same top and full available height | Recording layers, buffered ranges, background fills |
| `stack` | Distinct fixed-height lanes; track grows | Execution attempts, dense logs, readable project tasks |
| `share` | Distinct lanes divide a fixed available height | Calendar/resource conflicts, compact schedules |
| `cascade` | Items offset vertically with partial overlap | Display priorities or visual layering without a tall row |
| `fixed` | Application assigns lanes explicitly | Media tracks, reserved channels, automation lanes |
| `custom` | Consumer supplies a deterministic layout strategy | Domain-specific geometry or density views |

`pack` is lane reuse, not a distinct overlap rule: both `stack` and `share` normally reuse lanes after intervals finish. A non-packing strategy can reserve a lane per item or explicit group where that is useful. A policy of rejecting overlapping items belongs to edit constraints, not layout: externally supplied conflicting reservations must still be visualizable.

### 13.2 Public policy contract

```ts
/** How simultaneous items consume vertical space within a track. */
export type OverlapPolicy =
  | {
      readonly mode: "overlay";
    }
  | {
      readonly mode: "stack";
      readonly laneHeight?: number;
      readonly laneGap?: number;
    }
  | {
      readonly mode: "share";
      readonly allocation?: "track" | "component";
      readonly expandIntoFreeLanes?: boolean;
      readonly laneGap?: number;
      readonly minLaneHeight?: number;
      readonly overflow?: "compress" | "grow" | "summary";
    }
  | {
      readonly mode: "cascade";
      readonly offset: number;
      readonly minItemHeight?: number;
    }
  | {
      readonly mode: "fixed";
      readonly laneCount: number;
      readonly collision?: "overlay" | "diagnostic";
    }
  | {
      readonly mode: "custom";
      readonly strategy: string;
    };
```

These policies are contributed by `layoutFeature` as definition extensions and options. Item-level configuration can designate layout roles such as normal participant, background or foreground (non-participating), plus priority or fixed lane. Do not count a playhead or background range as an overlapping normal item.

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    media: mediaFeature,
  }),
  tracks,
  items,
  getTrackLayout: track => ({
    height: track.type === "video" ? 84 : 60,
    padding: { top: 4, bottom: 4 },
    overlap: track.type === "video"
      ? { mode: "overlay" }
      : { mode: "share", allocation: "component", laneGap: 2,
          minLaneHeight: 12, overflow: "grow" },
  }),
});
```

### 13.3 Lane calculation and height allocation

Separate interval lane assignment from final pixel placement. For positive-length finite intervals, use half-open semantics `[start, end)` so an item ending at t does not conflict with one starting at t. Resolve open items to a supplied observation horizon for layout; keep their original open extent. If horizon precedes start, draw no positive-length bar and report or defer according to the presentation contract. Points use a separate placement/collision policy: they do not consume a duration, and their pixel glyph width must not alter semantic time overlap.

Use a sweep sorted by start, end and stable ID. A min-heap of occupied lanes ordered by end plus an available-lane heap yields deterministic lane reuse in O(n log n) for interval partitioning. For the MVP, a simple sorted lane scan is acceptable if tests and benchmarks justify it; keep the public model independent of the algorithm.

For a fixed available height `H` after padding, `k` lanes and gap `g`, the equal share height is `(H - (k - 1) * g) / k`. Validate nonnegative height and gaps. With `H=60`, `k=3`, `g=2`, each lane receives 18.67 px. Pixel rounding should preserve the total rather than accumulate errors.

- **Track-wide allocation** uses maximum concurrency across the track. It provides consistent lane height and stable vertical alignment throughout the visible range.
- **Component allocation** computes connected overlap components independently. A later disconnected item can use the full track height. Do not recompute components from only clipped visible items, or panning will make items jump.
- **Expand into free lanes** optionally allows an item to span adjacent lanes that remain free for its entire temporal extent (calendar-style width expansion rotated into the vertical dimension). It must never cross a lane occupied at any time during that item. Start with this disabled.
- **Minimum height** is explicit: compress allows smaller lanes; grow raises track height until every lane fits; summary draws an overflow representation for hidden lanes. Summary must expose hidden item counts and selection/accessibility paths. Do not silently drop items. For impossible geometry (e.g. gaps alone exceed the height), reduce gaps or use a documented fallback; do not generate negative rectangles.
- **Cascade** uses a configurable offset and decreases available item height as needed, or grows according to explicit settings. Paint order controls visible portions; it is not lane ownership.

Layout stability matters for live data. Adding one overlapping item can legitimately change a shared-height component, but moving the playhead or panning must not shuffle lanes. Use deterministic tie-breaking. Optional previous-lane preferences may be added later to reduce visual movement on live refreshes; never let those violate collision rules.

### 13.4 Pluggable strategies

```ts
/** An item ready for lane arrangement, before viewport clipping. */
export interface LayoutItem {
  readonly id: string;
  readonly extent: TemporalExtent;
  readonly role: "normal" | "background" | "foreground";
  readonly priority: number;
  readonly preferredLane?: number;
}

/** Logical lane placement, independent of horizontal pixel scaling. */
export interface ItemPlacement {
  readonly itemId: string;
  readonly top: number;
  readonly height: number;
  readonly lane?: number;
  readonly laneSpan?: number;
  readonly zIndex: number;
}

/** Result of arranging a track, with diagnostics rather than hidden invalid data. */
export interface TrackArrangement {
  readonly height: number;
  readonly items: readonly ItemPlacement[];
  readonly diagnostics: readonly LayoutDiagnostic[];
}

/** A replaceable, pure track layout algorithm. */
export type TrackLayoutStrategy = (input: {
  readonly items: readonly LayoutItem[];
  readonly availableHeight: number;
  readonly openEnd: number;
  readonly policy: OverlapPolicy;
}) => TrackArrangement;
```

The strategy returns vertical geometry only. The scale and viewport pipeline later calculate x and width, clipping flags, milestone glyphs and hit regions. A custom strategy must return finite nonnegative geometry, stable IDs and diagnostics for omitted items. The layout capability validates that result. Avoid arbitrary React nodes in strategy output.

### 13.5 Paint order and hit testing

Full overlay requires intentional stacking. Offer configurable paint ordering by priority, insertion order, duration or item type. Define deterministic ties by stable identity. Render selection handles above ordinary items without changing lane assignment. Hit testing should follow paint order, allow keyboard selection of covered items and optionally expose cycling or a list of candidates when intervals overlap. Backgrounds should usually be non-interactive. Dependencies and cursor layers have explicit z-order rather than accidental CSS order.

```ts
const bookingPresentationFeature = defineTimelineFeature({
  name: "bookingPresentation",
  dependencies: [layoutFeature],
  contributeOptions: () => ({
    layoutStrategies: { occupancy: occupancyLayout },
    itemPaintOrder: [bookingPaintOrder],
  }),
});
```

### 13.6 Collision policies for editing

Independently of rendering, a constraint can permit or refuse a proposed move:

```ts
const resourcePolicyFeature = defineTimelineFeature({
  name: "resourcePolicy",
  dependencies: [editingFeature],
  contributeOptions: () => ({
    constraints: [validateResourceCapacity, validateAvailability],
  }),
});
```

Potential policies: allow overlaps, reject them, allow up to N concurrent items, permit overlaps across distinct channels, or prevent overlaps only among certain types. Ripple edits, push behavior and automatic conflict resolution are optional semantic operations, not implicit side effects of layout. Existing invalid content remains visible and diagnostically marked in a read-only viewer.

## 14. Viewport, sizing and virtualization

The viewport capability owns horizontal time range, vertical scroll position and viewport dimensions; the layout capability owns intrinsic and effective track heights. Expose range limits, anchor-based zoom, pan, fit-to-content, fit-selection, zoom-to-item, scroll-to-track and reveal-item operations. Define whether fit includes collapsed/filtered tracks and markers. Expose controlled state and update callbacks. Do not force auto-fit on every data change.

Track sizing supports default/minimum/maximum height, variable height, manual resizing and explicit height overrides. When stacking grows a track, distinguish its requested base height from computed effective height. Pinning top/bottom tracks is a separate capability with its own visible-region calculation. Preserve scroll anchors when tracks above the viewport expand or change height.

Virtualization is a read optimization: it must not change semantic data or layout. Compute cumulative track offsets and use binary search for variable-height visible rows plus overscan. Clip horizontal intervals against the visible time range, optionally add indexed interval lookup once benchmarks justify it. Use stable row and item keys, retain focus for virtualized content, and keep hit testing consistent with clipping. Do not assign new lanes based on the visible subset. For huge data, support application-side window loading with explicit completeness metadata; do not claim a loaded subset is the whole timeline.

## 15. Selection, focus and commands

Support single selection, multi-selection, track selection, item selection, range selection, and keyboard navigation as opt-in capabilities. Keep identity-based selection separate from DOM focus. A selection can persist while hidden, virtualized or collapsed. A range is a temporal region and optional track scope, not necessarily a set of selected items.

```ts
/** A typed selection of entities; empty collections mean nothing is selected. */
export interface TimelineSelection {
  readonly trackIds: readonly string[];
  readonly itemIds: readonly string[];
  readonly range?: {
    readonly time: TimeRange;
    readonly trackIds?: readonly string[];
  };
}

timeline.selectItem("clip-1", { additive: true });
timeline.selectRange({ start: 100, end: 250 });
timeline.clearSelection();
```

Commands are optional descriptors over semantic methods (id, label, enabled, execute). Shortcut dispatch is a framework/UI concern. Built-in integrations contribute commands to the commands capability; the command registry does not import all feature implementations. Clipboard, duplication and history should be separate optional features with domain validation. No editable behavior is implied by installing selection.

## 16. Markers, playheads and independent presentation layers

Distinguish track items, track/global markers, cursors/playheads, and other visual overlays. All use the same time scale, but not all participate in lane allocation or document history.

```ts
/** A temporal annotation, either global or scoped to a track. */
export interface TimelineMarker<Data = unknown> {
  readonly id: string;
  readonly time: number;
  readonly trackId?: string;
  readonly data: Data;
}

/** A renderable overlay descriptor contributed by a feature. */
export type TimelineOverlay =
  | { readonly id: string; readonly kind: "line"; readonly time: number;
      readonly trackId?: string; readonly layer: "background" | "foreground" }
  | { readonly id: string; readonly kind: "range"; readonly range: TimeRange;
      readonly trackId?: string; readonly layer: "background" | "foreground" };
```

Markers can be persisted annotations; playheads are usually session or external state; selection ranges are view state. Background bands (maintenance, weekends, availability), loop regions, scrubber lines, snap guides, annotations and dependency links are feature-contributed presentation sources. Do not make a global overlay occupy a track or collide with clips. Use separate reactive models so that one playhead tick does not rebuild every item's layout.

## 17. Live clock, playback and open intervals

The current time, playback cursor, loaded/observed data horizon and visible time range are independent concepts. Live recording can continue while a user inspects an earlier position. Future reservations remain visible even if the historical playback cursor is capped at observed data.

```mermaid
flowchart LR
  C[External clock] --> N[Now indicator]
  C --> F[Optional follow-live policy]
  F --> V[Viewport]
  H[Observed data horizon] --> O[Open-interval presentation]
  U[User playback controls] --> P[Playhead]
  P --> S[Optional application snapshot projection]
  S --> D[Presented data]
```

```ts
/** Clock abstraction; values use the timeline coordinate domain. */
export interface TimelineClock {
  now(): number;
  subscribe(listener: () => void): () => void;
}
```

The clock is injected, including a deterministic test clock. The live feature can provide a now line and rolling windows. The playback feature can provide seek, play, pause, speed and loops, with an explicit available range and clock driver. An external media player or observed execution history may own the playback state entirely. Do not pretend that advancing a cursor executes anything. Clamp replay to observed history only when requested by the consumer; a calendar or media editor may seek anywhere within its own defined bounds. Open intervals are visually resolved to an explicit horizon, not necessarily the playback cursor or wall clock. Do not update stored item end times on every clock tick.

```ts
const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    ...liveTimelineFeatures(),
    playback: playbackFeature,
  }),
  tracks,
  items,
  clock: serverAdjustedClock,
  observedUntil: lastObservedTime,
  followLive: false,
});
```

Follow-live should be explicit and user-interruptible: manually panning away suspends it until the user chooses "Go live". Stop subscriptions on disposal and avoid duplicate clock timers. Applications own polling, event ingestion, deduplication and historical reconstruction. A last-observed state is not a fabricated complete event history.

## 18. Editing and item-specific operations

Editing is an optional capability. It owns semantic operation dispatch, preview, permission checks, constraints and atomic publication. Item definitions contribute operation handlers through an editing-owned extension contract. A domain-specific item may be entirely read-only or support only a subset of operations.

```ts
/** Proposed move in the instance's time domain, optionally to another track. */
export interface MoveTarget {
  readonly trackId: string;
  readonly start: number;
}

/** Item-type-specific edit operations; missing handlers mean unsupported. */
export interface ItemOperations<Item, Draft> {
  readonly move?: (draft: Draft, item: Item, target: MoveTarget) => void;
  readonly resizeStart?: (draft: Draft, item: Item, time: number) => void;
  readonly resizeEnd?: (draft: Draft, item: Item, time: number) => void;
  readonly split?: (draft: Draft, item: Item, time: number) => readonly string[];
}
```

```ts
interface ClipData {
  readonly assetId: string;
  readonly position: number;
  readonly duration: number;
  readonly sourceOffset: number;
  readonly sourceDuration: number;
}

export const mediaFeature = defineTimelineFeature({
  name: "media",
  dependencies: [editingFeature],
  trackTypes: {
    video: defineTrackType<{ name: string }>(),
    audio: defineTrackType<{ name: string }>(),
  },
  itemTypes: {
    clip: defineItemType<ClipData>({
      getExtent: ({ data }) => ({
        kind: "interval",
        start: data.position,
        end: data.position + data.duration,
      }),
      operations: {
        move: moveClip,
        resizeStart: trimClipStart,
        resizeEnd: trimClipEnd,
        split: splitClip,
      },
    }),
  },
});
```

`operations` is contributed by editing, not a mandatory kernel definition field. A real implementation must type these handlers with the installed data and draft capabilities. Generic definition examples intentionally omit the full inference machinery.

For a unit-speed clip, trimming its beginning by delta changes timeline position, duration and source offset together:

```ts
/**
 * Computes a unit-speed clip's new data after trimming its leading edge.
 * @param data - Original clip data, in a single frame coordinate domain.
 * @param time - Proposed new leading edge in that domain.
 * @returns The trimmed clip data, preserving its original trailing edge.
 * @throws RangeError When the trim exceeds media bounds or removes the whole clip.
 */
export function trimClipDataStart(data: ClipData, time: number): ClipData {
  const delta = time - data.position;
  const duration = data.duration - delta;
  const sourceOffset = data.sourceOffset + delta;
  if (
    !Number.isSafeInteger(time) ||
    duration <= 0 ||
    sourceOffset < 0 ||
    sourceOffset + duration > data.sourceDuration
  ) {
    throw new RangeError("Trim exceeds clip bounds");
  }
  return { ...data, position: time, duration, sourceOffset };
}
```

This simple example assumes timeline and source share integer frame units, source duration is known, and playback rate is one. Speed changes, source-to-timeline time conversion, transitions, linked audio/video and ripple editing are later domain-specific extensions.

```ts
timeline.moveItem("clip-1", { trackId: "v2", start: 200 });
timeline.resizeItem("clip-1", { edge: "start", time: 210 });
timeline.splitItem("clip-1", 250);
```

A point only supports moving; a read-only recording need not support any of these. Do not silently fall back to writing generic `start` and `end` fields. Check operation availability for handles, keyboard shortcuts and commands using the same semantic operation contract. Type inference prevents unsupported instance APIs when editing is absent; runtime checks still handle item-type-specific and record-specific restrictions.

### Gesture lifecycle

```mermaid
flowchart TD
  A[Pointer or keyboard interaction] --> B[Semantic operation intent]
  B --> C[Proposed time and track target]
  C --> D[Snap and constrain target]
  D --> E[Invoke item-type operation on draft]
  E --> F[Validate resulting draft]
  F --> G[Preview or atomic commit]
```

An interaction session records the starting data, selection and target. Pointer motion creates a transient preview, not persisted mutations. Final application revalidates the proposed edit against current content. If external refresh removes or changes the item during a gesture, cancel or explicitly rebase according to policy; do not overwrite newer records accidentally. Multi-item moves preserve relative offsets and validate atomically. Read-only mode must reject final content edits even if permissions changed during a gesture. Use the same operation path for pointer, keyboard, preview, and programmatic calls.

## 19. Snapping, constraints, dependencies and linked items

Snapping is a capability that consumes candidates contributed by other features. Use temporal proposals and a pixel tolerance converted via the current scale. Quantization (e.g. to integer frames) can be mandatory even when optional magnetic snapping is disabled.

```ts
/** A candidate temporal alignment supplied by a feature. */
export interface SnapCandidate {
  readonly time: number;
  readonly source: string;
  readonly priority?: number;
}

const frameSnappingFeature = defineTimelineFeature({
  name: "frameSnapping",
  dependencies: [snappingFeature],
  contributeOptions: () => ({
    snapSources: [getNearbyFrameBoundaries],
  }),
});
```

Other candidates include item starts/ends, markers, playheads, grid ticks, scheduling boundaries and availability transitions. Query only nearby candidates; exclude the moving item's own moving boundaries. Resolve ties deterministically. Show snap guides as transient overlays. Provide per-operation enable/disable, axis and track scope, thresholds, modifiers, and final constraint checking. An impossible snapped target must not be presented as valid.

Dependencies and linked items can be feature-owned typed records. A dependency may express finish-to-start timing or another domain relationship; it is not an implicit instruction to shift every item. Rendering can draw dependency lines, and constraints can report violations. Add automatic scheduling only when a real application needs it. Linked audio/video edits or grouped reservations should share one atomic operation. Keep relationship state separate from visual rows.

## 20. Renderer and interaction adapters

Rendering must remain independent of definitions and the state engine. React is the first adapter, not a requirement for using the library. Provide headless render data including stable entity IDs, resolved extents, logical geometry, clipping flags, row offsets, layer order, selection/focus state and semantic interaction eligibility.

```tsx
<TimelineView
  timeline={timeline}
  itemRenderers={{
    interval: IntervalBar,
    point: Milestone,
    clip: VideoClip,
    recording: RecordingBar,
  }}
  trackRenderers={{
    video: VideoTrackHeader,
    audio: AudioTrackHeader,
    recorder: RecorderHeader,
  }}
  renderTimeAxis={TimeRuler}
/>
```

`TimelineView` is the proposed optional reference UI, not the headless React hook. It should use only public hooks and interaction contracts. It does not interpret clip data, calculate recording status or know what a workflow task means.

Offer a minimal DOM implementation with a fixed/sticky track-header column, horizontal time ruler, vertically scrollable row body, independent overlays and keyboard interaction. Supply renderer contexts with strongly typed item/track data and layout metadata. Consumers can render with HTML, SVG or Canvas, or completely replace the supplied UI. Canvas/WebGL adapters are not MVP requirements.

Pointer events are translated into semantic intents at the adapter boundary. The adapter handles event capture, wheel normalization, touch, client coordinate conversion, auto-scroll and focus restoration. Core takes numeric proposals and never depends on DOM events. Provide accessible controls, labels, keyboard navigation, visible focus, and alternatives to color-only semantics. Support keyboard discovery of overlapping/covered items and virtualization without losing focus. Do not silently intercept ordinary page scrolling unless the interaction mode calls for it.

## 21. Suggested feature catalog and ownership

| Capability | Responsibility | Stage |
|---|---|---|
| `intervalsFeature` | Finite and optionally open interval definitions | MVP |
| `pointsFeature` | Point/milestone definitions | MVP |
| `viewportFeature` | Time range, zoom, pan, fit | MVP |
| `hierarchyFeature` | Parent resolution, cycle checks | MVP |
| `expansionFeature` | Expand/collapse, visible descendants | MVP |
| `layoutFeature` | Track arrangement and overlap strategies | MVP |
| `selectionFeature` | Identity-based item/track selection | MVP |
| `markersFeature` | Global/track markers | MVP |
| `cursorFeature` | Controlled temporal cursor | MVP |
| `virtualizationFeature` | Visible row/interval window | MVP/basic |
| `sizingFeature` | Controlled track heights | Next |
| `groupingFeature` | Derived groups | Next |
| `aggregationFeature` | Collapsed track summaries | Next |
| `filteringFeature` / `sortingFeature` | Derived order and visibility | Next |
| `pinningFeature` | Sticky track sections | Later |
| `overlaysFeature` | Time regions, additional lines and layers | MVP/basic |
| `liveFeature` | Clock, now, follow window, observation horizon | Next |
| `playbackFeature` | Seek, speed, loop, play/pause | Next |
| `editingFeature` | Move, resize, split, atomic semantic operations | Next |
| `snappingFeature` | Candidate-based snapping | Next |
| `constraintsFeature` | Edit policies and diagnostics, if reuse warrants a standalone feature | Next |
| `commandsFeature` | Declarative command descriptors | Later |
| `historyFeature` | Undo/redo, grouped gestures | Later |
| `clipboardFeature` | Copy/paste, domain-aware transforms | Later |
| `dependenciesFeature` | Temporal relationships and visualization | Later |
| `keyframesFeature` | Point/curve editing and interpolation | Later |
| `recurrenceFeature` | Bounded recurrence projection | Later/domain extension |

This is a capability map, not a requirement to create a folder, feature instance and registry for every row in the table. Combine cohesive mechanisms when there is no useful independent installation. Filtering and sorting, for example, can start as one model feature. Keep simple pure helpers as helpers.

## 22. Feature presets

Presets are typed feature maps, not a new abstraction. Each capability has exactly one owner; explicitly reject conflicts when combining presets. Design standard, editable and live presets as complementary rather than overlapping bundles where feasible.

```ts
/** The features needed for a basic read-only temporal viewer. */
export const standardTimelineFeatures = () => timelineFeatures({
  intervals: intervalsFeature,
  points: pointsFeature,
  viewport: viewportFeature,
  hierarchy: hierarchyFeature,
  expansion: expansionFeature,
  layout: layoutFeature,
  selection: selectionFeature,
  markers: markersFeature,
  cursor: cursorFeature,
  overlays: overlaysFeature,
  virtualization: virtualizationFeature,
});

const timeline = createTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    ...editableTimelineFeatures(),
    recordings: recordingFeature,
  }),
  tracks,
  items,
});
```

A minimal timeline may use only base definitions and a viewport. A standard view need not support editing or history. Custom consumers can remove unnecessary features as long as their dependency requirements are satisfied. Avoid creating a separate instance class per application family.

## 23. End-to-end examples that prove the design

### A. Gantt / execution timeline

```tsx
function ExecutionTimeline({ rows, attempts, observedUntil }: ExecutionProps) {
  const timeline = useTimeline({
    features: standardTimelineFeatures(),
    timeAdapter: elapsedMilliseconds(),
    tracks: toExecutionTracks(rows),
    items: toExecutionItems(attempts),
    openEnd: observedUntil,
    getTrackLayout: () => ({
      height: 28,
      overlap: { mode: "stack", laneHeight: 24, laneGap: 2 },
    }),
  });
  return <TimelineView timeline={timeline} itemRenderers={executionRenderers} />;
}
```

Use nested groups, attempts, milestones, shared selection with an external inspector and controlled cursor. Render overlapping attempts without interpreting their status in core. Show open attempts to an explicit horizon. Include a second instance with independent state to prove no singleton state.

### B. Live ingest / recorder schedule

```tsx
function IngestScheduler({ recorders, recordings, reservations }: IngestProps) {
  const timeline = useTimeline({
    features: timelineFeatures({
      ...standardTimelineFeatures(),
      ...liveTimelineFeatures(),
      ...editableTimelineFeatures(),
      recordings: recordingFeature,
      reservations: reservationFeature,
      availability: recorderAvailabilityFeature,
    }),
    timeAdapter: epochMilliseconds(),
    clock: recorderClock,
    tracks: toRecorderTracks(recorders),
    items: toRecorderItems(recordings, reservations),
    getTrackLayout: () => ({
      height: 72,
      overlap: { mode: "share", allocation: "component", laneGap: 2 },
    }),
  });
  return <TimelineView timeline={timeline} itemRenderers={recorderRenderers} />;
}
```

Demonstrate current recordings extending live, future reservations, maintenance backgrounds, compact overlapping lanes, optional movement of reservations, and validation of resource conflicts. Active recordings remain read-only. Network operations remain external; the application's server acceptance determines authoritative reservation state.

### C. Media editing

```tsx
const timeline = useTimeline({
  features: timelineFeatures({
    ...standardTimelineFeatures(),
    ...editableTimelineFeatures(),
    media: mediaFeature,
    frameSnapping: frameSnappingFeature,
  }),
  timeAdapter: createFrameAdapter({
    frameRate: { numerator: 25, denominator: 1 },
    dropFrame: false,
  }),
  tracks: mediaTracks,
  items: mediaClips,
  getTrackLayout: () => ({ height: 80, overlap: { mode: "overlay" } }),
  state: { cursor: playerFrame },
  onCursorChange: seekPlayer,
});
```

Provide clip movement, trimming, splitting, frame-accurate snapping and renderers for thumbnails/waveforms. The player supplies real playback position and the application supplies media assets. Initially use synthetic thumbnails and waveforms to test the engine, not a media decoder. Transition and ripple editing are later increments.

### D. Resource calendar

Demonstrate absolute time, time zones, daily/weekly ranges, resource grouping, availability backgrounds, moving/resizing bookings and fixed-height sharing. Compare `overlay`, `stack`, `share` (track-wide), and `share` (component-local) using the same dataset. Calendar recurrence and DST-aware scheduling should be adapter/domain concerns, with bounded expansion into presentation items. Do not store an infinite recurrence as an infinite interval.

### E. External custom feature playground

Build an example that declares a new item type, track type, layout strategy, snap source, state slice and edit constraint using only published entry points. It must not import `src/core` internals. Include a type test that unknown definition fields and unavailable instance methods are rejected. Move an actual built-in feature into the consumer as a test of the public extension surface.

## 24. Performance, correctness and testing

Use strict TypeScript, declaration generation and type-level tests. Keep JSDoc complete for exported APIs: purpose, parameters, type parameters, return values, thrown errors, lifecycle ownership and invariants. Test pure functions independently of React. Use deterministic fixture data and an injected clock. Verify package exports by building and importing from an external test consumer, not only path aliases.

### Critical invariants and test cases

| Area | Acceptance tests |
|---|---|
| Type inference | Installed definitions infer precise item/track unions; unknown types rejected; optional methods absent without their feature |
| Contributions | Duplicate definitions, feature names, state owners and method names refused; dependency order deterministic |
| Scale | Round-trip time/pixel conversion; zoom anchor preserved; negative time origins; invalid ranges; frame quantization |
| Hierarchy | Nested tracks, expansion state preserved, cycles and missing parents diagnosed |
| Overlap | Half-open touching intervals reuse lanes; nested overlaps and equal starts; deterministic ties; multiple disconnected components |
| Shared height | Fixed track height; correct lane height with gaps; local component heights; optional grow fallback; no negative geometry |
| Overlay | Correct priority and hit testing; covered items still selectable; foreground/background do not consume lanes |
| Open intervals | Explicit horizon, horizon before start, expanding into future reservation; no invented end timestamp |
| Point items | Zero-duration rendering and selection without false temporal overlap |
| Virtualization | Visible range correctness, variable heights, preserved focus, scroll anchoring; no lane changes when panning |
| Controlled state | Accepted/refused updates, no stale internal copy; stable selection on refresh |
| Editing | Unsupported handlers refused; trim/split invariants; multi-item atomicity; preview and final validation equivalent |
| History | One gesture one entry; unrelated live/view updates not recorded; undo restores correct order and payloads |
| Lifecycle | Disposal, failed initialization cleanup, Strict Mode, independent instances and clocks |
| Accessibility | Keyboard navigation, expand/collapse, focus after virtualization, discover covered items, non-color status labels |

### Benchmarks

Measure rather than assume performance. Use 100, 1,000, 10,000 and (where practical) 100,000 items with both sparse and heavily overlapping distributions. Measure initial index and arrangement, viewport panning and zoom, single-item data refresh, live open-end extension, track collapse, drag preview and cursor update. Inspect render counts separately from pure computation. Cursor-only changes must not recompute the layout pipeline. A pan should only recompute viewport-dependent stages. Set performance budgets after baseline measurements on documented hardware. Add interval indexes, incremental arrangement and worker offloading only where the data supports them.

## 25. Iterative implementation roadmap

### Phase 0 — Define the MVP contracts

Establish package exports, immutable typed records, feature registration, identity and time extent semantics, public extension boundary, pure time math, test harness. Decide the exact controlled-state and data-replacement contract before adding UI. Implement one generic track, intervals and points. Keep feature typing as small as possible while proving per-instance inference.

### Phase 1 — Read-only headless timeline

Implement indexes, pure time scale and viewport, interval arrangement with `overlay`, `stack` and `share` (track allocation), basic track geometry and visible window, selection and controlled cursor. Expose a stable instance with subscriptions and disposal. Add tests for overlap policies and independent instances. No editing, history, persistence or media features yet.

### Phase 2 — React and Gantt reference example

Implement `useTimeline` and selector hooks. Add a reference DOM renderer, track headers, time axis, virtualization, markers, pointer pan/zoom, keyboard and accessibility. Demonstrate nested tracks, expand/collapse, controlled and uncontrolled state, and customizable rendering. Implement component-local sharing and explicit paint order; compare every overlap mode on a single dataset. Implement only the minimal overlay rendering needed by the examples.

### Phase 3 — Live data and richer track capabilities

Add open-interval horizon, injected clock, live follow mode, independent cursor/playback controls, track sizing and collapsed aggregation. Implement a live monitor and recorder schedule using external data fixtures. Verify data refresh does not reset viewport or selection, clock ticks do not mutate document content, and replay can remain historical while live data updates. Add sorting/grouping only when useful in these examples.

### Phase 4 — Semantic editing

Introduce draft updates, final constraints, typed item operations, move/resize previews, snapping candidates and controlled content proposals. Prove with reservation edits and conflict policies. Implement one atomic multi-item move. Add history if an internally owned editable document requires it. Do not implement server-side scheduling or auto-resolve conflicts by default.

### Phase 5 — Media editing

Add a frame adapter, clip feature, unit-speed trim/split, media-oriented track definitions and fixed/overlay policies. Use external player state and custom media renderers. Extend to source-rate conversion, transitions and linked items only after the simple editor proves the contract. Benchmark frame precision and gesture latency.

### Phase 6 — Consolidation and extension proof

Run external feature tests against package builds, inspect API surface, remove unnecessary feature boundaries, document presets and extension examples. Add calendar-specific adapters and resource examples, commands, clipboard, pinning and other optional capabilities according to actual need. Consider publishing additional framework adapters only after the headless API is stable.

## 26. Implementation instructions and completion criteria

The initial implementation should deliver a useful working read-only library and example, not a large collection of incomplete modules. Build one increment at a time; each increment must demonstrate the intended architecture in a runnable example. Preserve small, cohesive modules, documented public contracts, and minimal dependencies. Avoid private imports from built-ins, global stores, singleton clocks, type-level machinery without a real consumer, and speculative plugins.

Initial release is complete when a consumer can create a typed timeline, define an external item type, render it through a React adapter, zoom and pan, expand/collapse nested tracks, control selection and a cursor, and switch between overlay, stacking and fixed-height sharing with no kernel changes. It must handle points and open intervals, preserve state on refresh, and render large datasets through virtualization. The generic renderer must not contain application-specific branching. The optional later phases are explicitly out of initial-release scope.

### Decisions to validate during implementation

- Exact inference signatures for feature-contributed definitions, extension callbacks and instance APIs. Draft snippets illustrate the desired developer experience rather than a complete type implementation.
- Whether one small reactive primitive suffices for both controlled state and high-frequency live state; measure and choose the simplest correct implementation.
- Whether canonical records with application payloads are sufficient before introducing accessor-based input integration.
- Default shared-height allocation (`track` for stability is recommended), overflow fallback (`grow` for readability unless fixed height is required), and point placement policy.
- Whether layout and overlap policies should remain one cohesive capability or be separated after multiple custom strategies exist.
- Whether the reference renderer needs to become a published package, and which runtime dependencies are justified by actual examples.

The central acceptance criterion: every standard capability and domain-specific extension must be achievable through the same public contracts available to external consumers. The engine is temporal and headless; applications supply meaning and rendering.
