# Extending

A feature is an ordinary object: the built-in ones are written with what is below, and nothing else.
Each section names one written outside the package.

## Choosing features

A timeline has the features it is given. Presets are plain maps of them: spread those that are needed,
leave out or add any.

| Preset                       | Adds                                                           |
| ---------------------------- | -------------------------------------------------------------- |
| `genericRecordFeatures()`    | Types of records: `track`, `interval`, `point`                 |
| `viewerFeatures()`           | All a read-only timeline needs, without types of records       |
| `standardTimelineFeatures()` | Both of the above                                              |
| `liveTimelineFeatures()`     | A clock, following it, its line, open items that extend to it  |
| `aggregationFeatures()`      | Summaries of what is hidden                                    |
| `editableTimelineFeatures()` | Editing, by pointers and keys, and snapping                    |
| `commandFeatures()`          | Commands, with those of a viewer                               |
| `editorFeatures()`           | History, the clipboard, and their commands: over the two above |

Others are added one by one:

| Feature                                            | Adds                                     |
| -------------------------------------------------- | ---------------------------------------- |
| `genericEditingFeature`, `genericClipboardFeature` | How generic items are edited, and copied |
| `groupingFeature`                                  | Tracks under those of their groups       |
| `sizingFeature`                                    | Heights of tracks, changed by hand       |
| `playbackFeature`, `playbackCommandsFeature`       | A cursor that plays, and a key for it    |

```ts
const features = timelineFeatures({
  ...viewerFeatures(),
  ...editableTimelineFeatures(),
  ...commandFeatures(),
  ...editorFeatures(),
  grouping: groupingFeature,
  bookings: bookingsFeature,
});
```

A feature that depends on one left out does not compile, and is refused when the timeline is created.

## What to write

Before a feature, see whether an option is enough: the options that features contribute to are the
application's as well. A rule for one screen goes in `itemRules`, an overlay in `overlaySources`, a
command in `commands`.

| To                                       | Give                                                         | As in                                                       |
| ---------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Declare types of records                 | `trackTypes`, `itemTypes`                                    | [recordings](../examples/custom-features/src/recordings.ts) |
| Say how a type is edited                 | `operations` of its definition                               | [media](../examples/media-editor/src/media.ts)              |
| Say how another's type is                | `itemTypeMembers`                                            | `genericEditingFeature`                                     |
| Compute items, or tracks                 | `itemSources`, `trackSources`                                | [recurrence](../examples/custom-features/src/recurrence.ts) |
| Nest tracks                              | `trackParents`                                               | `groupingFeature`                                           |
| Hide, or order                           | `itemRules`, `trackRules`, `trackOrders`                     | [search](../examples/custom-features/src/search.ts)         |
| Place overlapping items                  | `layoutStrategies`                                           | [waterfall](../examples/custom-features/src/waterfall.ts)   |
| Extend open items                        | `horizonSources`                                             | [heartbeats](../examples/custom-features/src/heartbeats.ts) |
| Draw something beside items              | `overlaySources`, `markerSources`                            | [comments](../examples/custom-features/src/comments.ts)     |
| Refuse updates                           | `constraints`                                                | [bookings](../examples/resource-calendar/src/bookings.ts)   |
| Snap to something                        | `snapSources`                                                | [beats](../examples/custom-features/src/beats.ts)           |
| Offer an operation in menus and by a key | `commands`                                                   | [beats](../examples/custom-features/src/beats.ts)           |
| Keep state                               | `state`, with `check` and `reconcile`                        | [comments](../examples/custom-features/src/comments.ts)     |
| Start, and stop, something outside       | `onActivate` in `createTimeline`                             | [heartbeats](../examples/custom-features/src/heartbeats.ts) |
| Let others contribute to it              | An option of its own, a list or a map, read with `getOption` | `commandsFeature`                                           |

[Architecture](architecture.md) lists every option contributed to, and what each decides.

## Conventions

**Declare the type of a contribution written out of `defineTimelineFeature`**, with the timeline it
reads: no more than the state, options and members it needs.

```ts
/** What beats are read from. */
type BeatsTimeline = TimelineCore<TimelineTrack, TimelineItem, object, BeatsOptions>;

const beatSource: SnapSource<BeatsTimeline> = {
  getCandidates: ({ range }, timeline) => { … timeline.getOption("beat") … },
};
```

**Depend on what is read.** `dependencies` says which features must be there; types do not.

**Compute in models.** `defineModel((timeline) => …)` keeps its value while what it read is the same.
Read as little as is needed: a source reading the range is computed again by every pan, one reading a
model of the days shown is not (`getDays`, in [bookings](../examples/resource-calendar/src/bookings.ts)).

**Keep domain values in the domain.** An item type says what its payload means, by `getExtent` and its
operations: positions in frames, hours of a time zone, or a server's fields stay as they are.

**Refuse, rather than repair.** `refuse(diagnostic)` in an operation, or a diagnostic from a constraint:
the update is not made, its preview says why, and `subscribeRefusals` tells the application.

**Bound what is computed.** Occurrences of what repeats are computed for the range shown, from a rule
that is one record: never an endless item.

**Tie two features in a third.** `layoutSelectionFeature` knows layout and selection, so that neither
knows the other; it is left out with either.

## Commands and keys

A command is a label, and a call: what it does is an operation of the timeline, which the application
can call too. A key runs the first command that has it and can run. The application's come first, and
replace others of the same id:

```ts
const commands: readonly TimelineCommand<TimelineCore & HistoryApi>[] = [
  {
    id: "history.redo",
    label: "Again",
    keys: ["Mod+R"],
    execute: (timeline) => void timeline.redo(),
  },
];
```

`useTimelineShortcuts(timeline)` runs them in a page; `timeline.handleKey(event)` wherever else.

## Checking it

`pnpm test` in [custom-features](../examples/custom-features/README.md) runs against the build,
`pnpm check:package` against the package as published.
