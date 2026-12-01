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
  the build, and runs the package's own tests on the copies; it also compiles and tests features
  against the package as it would be published, out of the repository.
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

| Owner       | Option                                | Decides                                       |
| ----------- | ------------------------------------- | --------------------------------------------- |
| content     | `trackSources`, `itemSources`         | Records computed beside the application's     |
| content     | `horizonSources`                      | How far open items extend                     |
| content     | `itemReplacements`                    | Items presented otherwise than they are       |
| visibility  | `trackOrders`, `trackRules`           | Which tracks are shown, in which order        |
| visibility  | `itemRules`, `itemProjections`        | Which items are, and in place of hidden       |
| visibility  | `trackOutlines`                       | Levels, and what opens and closes             |
| hierarchy   | `trackParents`                        | Tracks nested in others                       |
| viewport    | `rangeConstraints`, `rangeHandlers`   | Which ranges are shown, what reacts to it     |
| layout      | `layoutStrategies`                    | Places of overlapping items                   |
| layout      | `trackLayoutRules`, `itemLayoutRules` | Heights, policies, roles, lanes               |
| layout      | `trackResizers`, `paintOrders`        | Heights changed by hand, what is above        |
| aggregation | `aggregationStrategies`               | Summaries of hidden items                     |
| selection   | `selectionRules`                      | What can be selected                          |
| view        | `itemGestures`, `itemFlags`           | What can be grabbed, what is told of items    |
| editing     | `editRules`, `constraints`            | What people can edit, what updates may not do |
| editing     | `editTransforms`                      | Where gestures take items                     |
| snapping    | `snapSources`                         | Times that edits snap to                      |
| history     | `historyRules`                        | Which updates are steps                       |
| commands    | `commands`                            | What menus list, and keys run                 |
| clock       | `tickHandlers`                        | What moves with the current time              |
| playback    | `playbackLimits`                      | What can be played                            |
| markers     | `markerSources`                       | Times annotated                               |
| overlays    | `overlaySources`                      | Lines and regions drawn with the items        |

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

**Records have one owner.** The application's by default: the timeline indexes what it is given, and
proposes changes of it, whole, to `onContentChange`; they are made when the application gives them back.
With `contentOwner: "timeline"`, it starts with what it is given and changes it itself. There are never
two writable copies. Records that hold the same keep their identity, and a refused set changes nothing.

**Updates are drafts.** `update(recipe)` reads and changes a draft that costs what it changes, whatever
the timeline holds; features check it as it would be made (`checkUpdate`); it is made whole, or not at
all, and tells every change in order. `dryRun` is the same without making it, which is what previews are.

**Editing is what types say.** An item type gives `operations`; one it leaves out is not supported, and
no write of a start and an end stands in for it. Another feature can give them to types it does not
declare (`itemTypeMembers`), as `genericEditingFeature` does. Pointers, keys and the application run the
same operations, with the same checks. Constraints read what an update changes: conflicts among what the
application gives stay shown.

**Gestures preview, then make one update.** A preview replaces items as presented, so layout, selection
and renderers follow it knowing nothing of editing. It is checked on every move, and again at its end on
the records as they are then; one whose records changed meanwhile is over, and overwrites nothing.
Transforms, such as snapping, decide where it goes; rounding to the time unit comes last, always. The
view only knows that items can be grabbed.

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

**History is made of updates.** A step is an update, so a gesture is one, and what is live, selected or
shown is none. It keeps the records before and after, which share all that did not change, and puts them
back in order, unchecked: what may not be done now was done then. Updates given the same `mergeKey`,
following each other, are one step, as a key held down is. Of records the application holds, a
proposal becomes a step once it gives them back, and records it gives otherwise clear the history rather
than be overwritten by an undo.

**Frames are whole.** A frame adapter counts frames from the first one, with an exact rational rate:
edits and the cursor are rounded to them whether they snap or not, and playing adds up the parts of
frames that pass. Drop-frame timecode skips numbers, never frames. What is drawn along an item, such as
thumbnails or a waveform, is drawn for the times in sight alone (`drawn`).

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

**Commands hold no logic.** They name operations, for menus and keys; each integration adds those of a
feature, and the commands feature knows none. Renderers keep the keys that move about (arrows, Home,
Space): they depend on what has the focus, and act first.

**Copies are what types say**, as edits are: `copyItem` decides what of a payload a copy keeps. The
clipboard is the timeline's own, and holds items as they were when copied.

**Groups are presented, not stored**: computed tracks, and parents contributed to the hierarchy. They
expand, collapse and are summarized as any track is, by features that know nothing of them. Sorting and
filtering need no feature: `trackOrders`, `trackRules` and `itemRules` are options.

**Calendars are the time adapter's, and the domain's.** The adapter labels and rounds (`quantum`) as
clocks of its zone show; `getCalendarDays` and `addWallTime` count days as long as they are. What repeats
is a record of the domain, expanded into the range shown.

**Integrations are split where someone would want one half.** Snapping to items and to ticks was two
features nobody took apart: it is one (`standardSnapsFeature`).

**What is published is listed by a test** (`test/api.test.ts`): it changes knowingly. Beside what
applications use, it holds what the built-in features copied out need, and no more of the kernel.

**Deferred**, until something needs them: overflow summaries (`overflow: "summary"`), persistence of
state, linked items and reconciliation of updates, pinned tracks, the system's clipboard, adapters for
other frameworks; and of media, clips at other speeds, transitions and ripple edits.

## Typing notes

Everything is inferred from `features`. TypeScript infers them while it looks at the rest of the same
object, so literals are widened in two places: callbacks without parameters, and lists mapped inline.
Give the callback its parameter (`(track) => ({ overlap: { mode: "share" } })`), and map records in a
function that says what it returns.

## Baseline

`pnpm bench`, Apple M5 Pro, Node 24, 200 nested tracks, dense overlaps, medians in milliseconds.

| Items   | Create and draw | Pan  | Zoom | Cursor | Move the horizon | Collapse | Drag 3 items | Edit one | Refresh one |
| ------- | --------------- | ---- | ---- | ------ | ---------------- | -------- | ------------ | -------- | ----------- |
| 1,000   | 0.8             | 0.01 | 0.01 | < 0.01 | 0.1              | 0.1      | 0.4          | 0.4      | 0.3         |
| 10,000  | 6.5             | 0.01 | 0.01 | < 0.01 | 0.1              | 0.1      | 2            | 2.7      | 2.5         |
| 100,000 | 103             | 0.03 | 0.03 | < 0.01 | 0.7              | 0.1      | 16           | 36       | 29          |

A drag is a move of the pointer: snapped, previewed, checked, laid out and drawn.
