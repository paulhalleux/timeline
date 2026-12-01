# Architecture

## One principle

A built-in feature is an ordinary consumer of the public extension API. The kernel knows **how**
features contribute, never **which** features there are.

```mermaid
flowchart BT
    B["Built-in features"] --> K["Kernel: records · state · options · models · lifecycle"]
    I["Integrations"] --> B
    C["Application features"] --> K
    C --> B
    P["Presets"] --> B
    P --> I
    R["React bindings, renderers"] --> B
```

Three things enforce it:

- Lint: features import the kernel through `core/index.ts`, which is published whole as
  `@timeline/core/kernel`; the kernel imports no feature; types are never asserted.
- `examples/custom-features` copies the built-in features out of the package, compiles them against
  the build, and runs the package's own tests on the copies.
- The renderer reads contracts (`DrawnTimeline`), and imports no feature.

## How a feature contributes

A feature adds values to the **options** of the features it depends on. A list is appended to the
list the application gives; a map is extended, and a key given twice is refused. There is no registry,
no token and no hook per transformation: the feature owning an option says what its entries mean.

```ts
const backgroundRule: SelectionRule<LayoutTimeline> = {
  isSelectable: (item, timeline) => getLayoutItem(timeline, item).role !== "background",
};

export const layoutSelectionFeature: TimelineFeature = defineTimelineFeature({
  name: "layoutSelection",
  dependencies: [layoutFeature, selectionFeature],
  contributions: { selectionRules: { background: backgroundRule } },
});
```

Contracts are generic over the timeline they read: a contribution declares its type, and reads the
state, options and members it names. `contributions` are static; `contributeOptions` computes those
that depend on options.

| Owner       | Option                                | Decides                                   |
| ----------- | ------------------------------------- | ----------------------------------------- |
| content     | `trackSources`, `itemSources`         | Records computed beside the application's |
| content     | `horizonSources`                      | How far open items extend                 |
| visibility  | `trackOrders`, `trackRules`           | Which tracks are shown, in which order    |
| visibility  | `itemRules`, `itemProjections`        | Which items are, and in place of hidden   |
| visibility  | `trackOutlines`                       | Levels, and what opens and closes         |
| viewport    | `rangeConstraints`, `rangeHandlers`   | Which ranges are shown, what reacts to it |
| layout      | `layoutStrategies`                    | Places of overlapping items               |
| layout      | `trackLayoutRules`, `itemLayoutRules` | Heights, policies, roles, lanes           |
| layout      | `trackResizers`, `paintOrders`        | Heights changed by hand, what is above    |
| aggregation | `aggregationStrategies`               | Summaries of hidden items                 |
| selection   | `selectionRules`                      | What can be selected                      |
| clock       | `tickHandlers`                        | What moves with the current time          |
| playback    | `playbackLimits`                      | What can be played                        |
| markers     | `markerSources`                       | Times annotated                           |
| overlays    | `overlaySources`                      | Lines and regions drawn with the items    |

Beside options, a feature brings types of records, members of their definitions, state by key (with
how each is checked and reconciled with the content), members of the timeline, and effects.

## Models

```mermaid
flowchart LR
    A["Application's records"] --> C["Content"]
    S["Sources"] --> C
    C --> V["Visible tracks and items"]
    RU["Orders, rules"] --> V
    V --> P["Projected items"]
    AG["Summaries"] --> P
    P --> L["Layout"]
    ST["Strategies, rules"] --> L
    L --> W["View"]
    VP["Viewport"] --> W
    VP --> O["Overlays"]
    OS["Overlay sources"] --> O
```

Each model is a function of a timeline (`getVisibleTracks(timeline)`), kept while what it read stays
the same, and works on any timeline, with the feature publishing it or not. Generic consumers read the
model of a stage, never the features filling it: selection, focus, layout and renderers follow a
feature that computes, hides or orders records without knowing it.

Expansion, for instance, is a track rule and an outline; hierarchy is a track order; the overlap modes
are strategies; the cursor, markers and the selected region are overlay sources.

## Decisions

**Records are the application's.** The timeline indexes what it is given and never writes it: records
that hold the same keep their identity, and a refused set changes nothing. Drafts, change journals and
history come with editing.

**State is written one way, whoever owns it.** A key the application gives in `state` is its own for as
long as the timeline lives: writing it only proposes a value, to `on<Key>Change`. What a proposal
builds on within a batch is the proposal before it.

**TanStack Store is the reactive primitive.** One atom holds everything; slices and models derive from
it, so cursor moves reach no layout. Values derived are boxed: the store takes `undefined` for a value
not computed yet, and would tell their readers they changed.

**Options are read one by one** (`getOption`), so that a callback given anew on each render computes
again only what calls it. Models compare what they read from callbacks, so that inline ones cost a
comparison, not a layout.

**Open items end at a horizon** that sources know, per item, or `openEnd`; at their own start when it is
unknown or earlier. Their declared extent stays open.

**Four times are kept apart**: the current time (`now`, from a clock), the cursor (moved by playback),
how far items are known to extend (the horizon), and the range shown. Features that tie two of them are
opt-in: following moves the range with the current time, until someone looks elsewhere; the clock
horizon extends open items to the current time, unless the application says how far. Playback knows no
clock, so something earlier is played while live data goes on. Ticks are session state: they change no
content, and lay out again only the tracks whose open items moved.

**Summaries are projections**, computed after visibility: what is hidden, and the track standing in for
it, come from that stage, so aggregation knows neither hierarchy nor expansion. They are laid out and
reached by keys, and are part of no content: not selected, not fit, never summarized again.

**Rules refine what the application says**: layout rules of features apply over `getTrackLayout`, as a
height changed by hand does.

**Subscriptions are the timeline's own.** The listeners of an atom miss changes once they write to what
they listen to. Listeners of a timeline run after each change, outside of it, and apart from each other.

**Shared height** is allocated per track by default, for stability, and grows to `minLaneHeight`;
points take no lane.

**Construction starts nothing.** Features register effects with `onActivate`; React activates on mount,
so dropped renders and strict mode leave nothing behind.

**Deferred**, until something needs them: overflow summaries (`overflow: "summary"`), expanding into
free lanes, persistence and history metadata of state, commands, sorting and grouping, and playback by
whole frames (a driver's fractions of frames, with the media editor).

## Typing notes

Everything is inferred from `features`. TypeScript infers them while it looks at the rest of the same
object, so literals are widened in two places: callbacks without parameters, and lists mapped inline.
Give the callback its parameter (`(track) => ({ overlap: { mode: "share" } })`), and map records in a
function that says what it returns.

## Baseline

`pnpm bench`, Apple M5 Pro, Node 24, 200 nested tracks, dense overlaps, medians in milliseconds.

| Items   | Create and draw | Pan  | Zoom | Cursor | Refresh one item | Move the horizon | Collapse |
| ------- | --------------- | ---- | ---- | ------ | ---------------- | ---------------- | -------- |
| 1,000   | 0.8             | 0.01 | 0.01 | < 0.01 | 0.3              | 0.1              | 0.1      |
| 10,000  | 6.7             | 0.01 | 0.01 | < 0.01 | 2.6              | 0.1              | 0.2      |
| 100,000 | 99              | 0.03 | 0.03 | < 0.01 | 31               | 0.7              | 0.1      |
