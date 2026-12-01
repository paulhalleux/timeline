import {
  type AnyRecords,
  type ContentChange,
  defineTimelineFeature,
  type DefinitionOptions,
  type Diagnostic,
  featureOptions,
  featureType,
  getChangedItems,
  MUTATION_CODES,
  type MutationResult,
  refuse,
  type Resolve,
  type TimelineCore,
  type TimelineDraft,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import {
  contentFeature,
  type ContentOptions,
  getItemExtent,
  type ItemReplacement,
} from "../content/content.ts";
import {
  getVisibleTracks,
  visibilityFeature,
  type VisibilityOptions,
} from "../visibility/visibility.ts";
import {
  type EditGesture,
  EDITING_CODES,
  type EditingApi,
  type EditingItemDefinition,
  type EditingOptions,
  type EditingState,
  type EditingTrackDefinition,
  type EditPreview,
  type EditProposal,
  type ItemOperationName,
  type ItemOperations,
  type MoveTarget,
} from "./types.ts";

/** What edits are made of. */
export type EditingTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  EditingState,
  ContentOptions &
    VisibilityOptions &
    EditingOptions &
    DefinitionOptions<EditingTrackDefinition, Resolve<EditingItemDefinition, AnyRecords>>
>;

/** Origin of the updates this feature makes. */
export const EDIT_ORIGIN = "edit";

/**
 * @param code - A code of {@link EDITING_CODES}.
 * @param message - What is wrong.
 * @param item - The item concerned, if one is.
 * @returns The problem.
 */
const describe = (code: string, message: string, item?: string): Diagnostic => ({
  code,
  message,
  severity: "error",
  ...(item === undefined ? {} : { item }),
});

/**
 * @param timeline - A timeline.
 * @param item - An item.
 * @returns What editing it means.
 */
const getOperations = (
  timeline: EditingTimeline,
  { type }: TimelineItem,
): ItemOperations<TimelineItem> => timeline.getOption("itemTypes")[type]?.operations ?? {};

/**
 * Tells why an item cannot be edited.
 *
 * @param timeline - A timeline.
 * @param item - An item.
 * @param operation - What to do to it.
 * @returns The reason; `undefined` when it can.
 */
const findObstacle = (
  timeline: EditingTimeline,
  item: TimelineItem,
  operation: ItemOperationName,
): Diagnostic | undefined => {
  if (timeline.getOption("readOnly") === true) {
    return describe(EDITING_CODES.READ_ONLY, "The timeline is only to be read.", item.id);
  }

  if (getOperations(timeline, item)[operation] === undefined) {
    return describe(
      EDITING_CODES.UNSUPPORTED_OPERATION,
      `Items of type "${item.type}" do not support "${operation}".`,
      item.id,
    );
  }

  const rules = Object.values(timeline.getOption("editRules") ?? {});

  return rules.every((rule) => rule.canEdit(item, operation, timeline))
    ? undefined
    : describe(EDITING_CODES.NOT_EDITABLE, `Item "${item.id}" cannot be edited so.`, item.id);
};

/**
 * Reads an item to edit.
 *
 * @param timeline - A timeline.
 * @param draft - The draft of an update.
 * @param itemId - Item id.
 * @param operation - What to do to it.
 * @returns The item.
 * @throws TimelineMutationError when it does not exist, or cannot be edited so.
 */
const requireItem = (
  timeline: EditingTimeline,
  draft: TimelineDraft,
  itemId: string,
  operation: ItemOperationName,
): TimelineItem => {
  const item =
    draft.getItem(itemId) ??
    refuse(describe(MUTATION_CODES.NOT_FOUND, `There is no item "${itemId}".`, itemId));
  const obstacle = findObstacle(timeline, item, operation);
  if (obstacle !== undefined) refuse(obstacle);

  return item;
};

/**
 * @param timeline - A timeline.
 * @param time - A time.
 * @returns The nearest one its unit allows.
 */
const quantize = (timeline: EditingTimeline, time: number): number =>
  timeline.getTimeAdapter().quantize?.(time) ?? time;

/**
 * @param timeline - A timeline.
 * @param item - An item.
 * @returns When it starts.
 */
const getStart = (timeline: EditingTimeline, item: TimelineItem): number => {
  const extent = timeline.getExtent(item);

  return extent.kind === "point" ? extent.time : extent.start;
};

/**
 * Moves an item, in the draft of an update.
 *
 * @param timeline - A timeline.
 * @param draft - The draft.
 * @param itemId - Item id.
 * @param target - Where to move it.
 * @throws TimelineMutationError when it cannot be moved there.
 */
const moveInDraft = (
  timeline: EditingTimeline,
  draft: TimelineDraft,
  itemId: string,
  target: Partial<MoveTarget>,
): void => {
  const item = requireItem(timeline, draft, itemId, "move");

  getOperations(timeline, item).move?.(draft, item, {
    trackId: target.trackId ?? item.trackId,
    start: quantize(timeline, target.start ?? getStart(timeline, item)),
  });
};

/**
 * Resizes an item, in the draft of an update.
 *
 * @param timeline - A timeline.
 * @param draft - The draft.
 * @param itemId - Item id.
 * @param edge - The end to move.
 * @param time - When to move it.
 * @throws TimelineMutationError when it cannot be resized so.
 */
const resizeInDraft = (
  timeline: EditingTimeline,
  draft: TimelineDraft,
  itemId: string,
  edge: "start" | "end",
  time: number,
): void => {
  const operation = edge === "start" ? "resizeStart" : "resizeEnd";
  const item = requireItem(timeline, draft, itemId, operation);

  getOperations(timeline, item)[operation]?.(draft, item, quantize(timeline, time));
};

/**
 * Finds the tracks items are moved to: each as many tracks further as the one grabbed.
 *
 * @param timeline - A timeline.
 * @param items - The items, the one grabbed first.
 * @param trackId - The track it is moved to.
 * @returns The track of each, by id.
 * @throws TimelineMutationError when there is none for one of them.
 */
const findTargetTracks = (
  timeline: EditingTimeline,
  items: readonly TimelineItem[],
  trackId: string | undefined,
): ReadonlyMap<string, string> => {
  const [grabbed] = items;
  const tracks = getVisibleTracks(timeline).map(({ id }) => id);
  const offset =
    trackId === undefined || grabbed === undefined
      ? 0
      : tracks.indexOf(trackId) - tracks.indexOf(grabbed.trackId);

  return new Map(
    items.map((item) => {
      if (offset === 0) return [item.id, item.trackId];

      const target = tracks[tracks.indexOf(item.trackId) + offset];

      return target === undefined
        ? refuse(
            describe(EDITING_CODES.NO_TRACK, `There is no track for item "${item.id}".`, item.id),
          )
        : [item.id, target];
    }),
  );
};

/** What a gesture does. */
interface GesturePlan {
  readonly operation: EditProposal["operation"];
  readonly label: string;
  readonly items: readonly TimelineItem[];
  /** The times it moves. */
  readonly times: readonly number[];
  /** Makes the edit in a draft. */
  readonly apply: (draft: TimelineDraft, delta: number, trackId: string | undefined) => void;
}

/**
 * Starts a gesture.
 *
 * @param timeline - A timeline.
 * @param plan - What it does.
 * @returns The gesture.
 */
const beginGesture = (timeline: EditingTimeline, plan: GesturePlan): EditGesture => {
  const { items, operation, times } = plan;
  let last: { readonly delta: number; readonly trackId: string | undefined } = {
    delta: 0,
    trackId: undefined,
  };
  // The preview this gesture wrote last: another one there, or none, means that it is over.
  let preview: EditPreview = { origins: items, items: {}, diagnostics: [] };

  const getTransforms = () => Object.values(timeline.getOption("editTransforms") ?? {});
  const isCurrent = (): boolean => timeline.getFeatureState("editPreview") === preview;
  const endTransforms = (): void => {
    for (const transform of getTransforms()) transform.end?.(timeline);
  };
  const write = (next: EditPreview): void => {
    preview = next;
    timeline.setState("editPreview", next);
  };
  const finish = (): void => {
    endTransforms();
    if (isCurrent()) timeline.setState("editPreview", null);
  };

  /** Moves times as transforms, then the time unit, let them. */
  const resolveDelta = (asked: number, free: boolean): number => {
    if (free) endTransforms();

    const transformed = free
      ? asked
      : getTransforms().reduce(
          (delta, transform) => transform.transform({ operation, items, times, delta }, timeline),
          asked,
        );
    const [first = 0] = times;

    return quantize(timeline, first + transformed) - first;
  };

  write(preview);

  return {
    update: ({ delta, trackId, free = false }) => {
      if (!isCurrent()) return;

      timeline.batch(() => {
        last = { delta: resolveDelta(delta, free), trackId };
        const result = timeline.dryRun((draft) => plan.apply(draft, last.delta, last.trackId), {
          origin: EDIT_ORIGIN,
          check: false,
        });
        // What cannot be done at all stays where it could be, and is told apart.
        if (!result.ok) {
          write({ ...preview, diagnostics: result.diagnostics });
          return;
        }

        const checked = timeline.dryRun((draft) => plan.apply(draft, last.delta, last.trackId), {
          origin: EDIT_ORIGIN,
        });
        write({
          origins: items,
          items: Object.fromEntries(
            [...getChangedItems(result.changes)].map(([id, item]) => [id, item ?? null]),
          ),
          diagnostics: checked.ok ? [] : checked.diagnostics,
        });
      });
    },
    end: ({ mergeKey } = {}) =>
      timeline.batch((): MutationResult<void> => {
        const isOutdated = !isCurrent();
        finish();

        return timeline.update(
          (draft) => {
            if (isOutdated) {
              refuse(
                describe(
                  EDITING_CODES.GESTURE_OUTDATED,
                  "What was being edited changed in the meantime.",
                ),
              );
            }

            plan.apply(draft, last.delta, last.trackId);
          },
          {
            label: plan.label,
            origin: EDIT_ORIGIN,
            ...(mergeKey === undefined ? {} : { mergeKey }),
          },
        );
      }),
    cancel: () => timeline.batch(finish),
  };
};

/**
 * Cancels the edit in progress when what it edits changes, or goes: newer records are never overwritten.
 *
 * @param preview - The edit in progress.
 * @param change - A change of content.
 * @returns The edit, unless it is over.
 */
const cancelOutdated = (
  preview: EditPreview | null,
  { current }: ContentChange,
): EditPreview | null =>
  preview?.origins.every((item) => current.itemsById.get(item.id) === item) === true
    ? preview
    : null;

/** Presents what is edited where the edit would take it. */
const previewReplacement: ItemReplacement<EditingTimeline> = {
  getReplacements: (timeline) =>
    new Map(Object.entries(timeline.getFeatureState("editPreview")?.items ?? {})),
};

/**
 * Tells which items an update puts on tracks that do not accept them.
 *
 * @param timeline - A timeline.
 * @param reader - The records, as the update leaves them.
 * @param items - The items it adds or changes.
 * @returns The problems.
 */
const checkAccepted = (
  timeline: EditingTimeline,
  reader: Pick<TimelineDraft, "getTrack">,
  items: readonly TimelineItem[],
): readonly Diagnostic[] =>
  items.flatMap((item) => {
    const track = reader.getTrack(item.trackId);
    const accepts =
      track === undefined ? undefined : timeline.getOption("trackTypes")[track.type]?.accepts;

    return accepts === undefined || accepts.includes(item.type)
      ? []
      : [
          describe(
            EDITING_CODES.TYPE_NOT_ACCEPTED,
            `Track "${item.trackId}" does not accept items of type "${item.type}".`,
            item.id,
          ),
        ];
  });

/**
 * Editing: what people do to items, as their types mean it.
 *
 * @remarks An operation changes a draft: it is previewed, checked, and made by the same code, whether it
 * comes from a pointer, a key, or the application. Constraints check every update as it would be made.
 * Nothing is edited that its type gives no operation for.
 */
export const editingFeature: TimelineFeature<{
  readonly state: EditingState;
  readonly options: EditingOptions;
  readonly api: EditingApi;
  readonly trackDefinition: EditingTrackDefinition;
  readonly itemDefinition: EditingItemDefinition;
}> = defineTimelineFeature({
  name: "editing",
  dependencies: [contentFeature, visibilityFeature],
  options: featureOptions<EditingOptions>(),
  trackDefinition: featureType<EditingTrackDefinition>(),
  itemDefinition: featureType<EditingItemDefinition>(),
  state: {
    editPreview: {
      initial: (): EditingState["editPreview"] => null,
      scope: "session",
      reconcile: cancelOutdated,
    },
  },
  contributions: { itemReplacements: { editing: previewReplacement } },
  checkUpdate: ({ changes, reader }, timeline) => {
    const items = [...getChangedItems(changes).values()].filter((item) => item !== undefined);
    const constraints = Object.values(timeline.getOption("constraints") ?? {});

    return [
      ...checkAccepted(timeline, reader, items),
      ...constraints.flatMap((constraint) =>
        constraint.check({ reader, items, changes }, timeline),
      ),
    ];
  },
  createTimeline: (timeline): EditingApi => {
    const edit = <Result>(
      label: string,
      recipe: (draft: TimelineDraft) => Result,
    ): MutationResult<Result> =>
      timeline.update(
        (draft) => {
          if (timeline.getOption("readOnly") === true) {
            refuse(describe(EDITING_CODES.READ_ONLY, "The timeline is only to be read."));
          }

          return recipe(draft);
        },
        { label, origin: EDIT_ORIGIN },
      );

    const moveItems: EditingApi["moveItems"] = (targets) =>
      edit("Move", (draft) => {
        for (const [id, target] of Object.entries(targets)) {
          moveInDraft(timeline, draft, id, target);
        }
      });
    const getItems = (ids: readonly string[]): readonly TimelineItem[] =>
      ids.flatMap((id) => timeline.getItem(id) ?? []);

    return {
      canEditItem: (itemId, operation) => {
        const item = timeline.getItem(itemId);

        return item !== undefined && findObstacle(timeline, item, operation) === undefined;
      },
      moveItem: (itemId, target) => moveItems({ [itemId]: target }),
      moveItems,
      resizeItem: (itemId, { edge, time }) =>
        edit("Resize", (draft) => resizeInDraft(timeline, draft, itemId, edge, time)),
      splitItem: (itemId, time) =>
        edit("Split", (draft) => {
          const item = requireItem(timeline, draft, itemId, "split");

          return getOperations(timeline, item).split?.(draft, item, quantize(timeline, time)) ?? [];
        }),
      removeItems: (itemIds) =>
        edit("Delete", (draft) => {
          for (const id of itemIds) {
            const item = requireItem(timeline, draft, id, "remove");
            getOperations(timeline, item).remove?.(draft, item);
          }
        }),
      beginMove: (itemIds) => {
        const items = getItems(itemIds);
        const starts = items.map((item) => getStart(timeline, item));
        // What is in progress has no end to move.
        const ends = items.flatMap((item) => {
          const { kind, end } = getItemExtent(timeline, item);

          return kind === "open" ? [] : [end];
        });

        return beginGesture(timeline, {
          operation: "move",
          label: "Move",
          items,
          times: [...new Set([...starts, ...ends])],
          apply: (draft, delta, trackId) => {
            const tracks = findTargetTracks(timeline, items, trackId);

            for (const [index, item] of items.entries()) {
              moveInDraft(timeline, draft, item.id, {
                trackId: tracks.get(item.id) ?? item.trackId,
                start: (starts[index] ?? 0) + delta,
              });
            }
          },
        });
      },
      beginResize: (itemId, edge) => {
        const items = getItems([itemId]);
        const times = items.map((item) => getItemExtent(timeline, item)[edge]);

        return beginGesture(timeline, {
          operation: edge === "start" ? "resizeStart" : "resizeEnd",
          label: "Resize",
          items,
          times,
          apply: (draft, delta) =>
            resizeInDraft(timeline, draft, itemId, edge, (times[0] ?? 0) + delta),
        });
      },
      edit,
      getEditPreview: () => timeline.getFeatureState("editPreview") ?? undefined,
    };
  },
});
