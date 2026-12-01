import {
  defineTimelineFeature,
  type Diagnostic,
  featureOptions,
  featureType,
  type AnyRecords,
  type DefinitionOptions,
  type MutationResult,
  type RecordSlots,
  refuse,
  type Resolve,
  type TimelineCore,
  type TimelineDraft,
  type TimelineFeature,
  type TimelineItem,
  type TimelineTrack,
} from "../../core/index.ts";
import { editingFeature } from "../editing/editing.ts";
import type { EditingApi, MoveTarget } from "../editing/types.ts";

/** Codes of the pastes refused. */
export const CLIPBOARD_CODES = {
  /** The type of an item does not support being copied. */
  NOT_COPIED: "NOT_COPIED",
  /** Nothing was copied. */
  EMPTY_CLIPBOARD: "EMPTY_CLIPBOARD",
} as const;

/** Where a copy goes, and the id it has. */
export interface CopyTarget extends MoveTarget {
  readonly id: string;
}

/** Members clipboards read from item type definitions. */
export interface ClipboardItemDefinition extends RecordSlots {
  /**
   * Adds a copy of an item. Items of types that do not say how are not copied.
   *
   * @param draft - The records.
   * @param item - The item, as it was when it was copied.
   * @param target - Where its copy goes.
   */
  copyItem?(draft: TimelineDraft, item: this["~item"], target: CopyTarget): void;
}

/** Options of {@link clipboardFeature}. */
export interface ClipboardOptions {
  /**
   * @param itemId - Id of an item copied.
   * @returns An id for its copy; that of the item by default. A number is added to one that is taken.
   */
  generateCopyId?(itemId: string): string;
}

/** State {@link clipboardFeature} keeps. */
export interface ClipboardState {
  /** Items copied, as they were. */
  readonly clipboard: readonly TimelineItem[];
}

/** Where items are pasted. What is left out stays as it was copied. */
export interface PasteTarget {
  /** When the first one starts: the others are as far from it as they were. */
  readonly time?: number;
  /** Track of all of them. */
  readonly trackId?: string;
}

/** Members {@link clipboardFeature} adds to a timeline. */
export interface ClipboardApi {
  /**
   * @param itemIds - Items to copy.
   * @returns Whether some could be.
   */
  copyItems(itemIds: readonly string[]): boolean;
  /**
   * Copies items, and removes them, as one update.
   *
   * @param itemIds - The items.
   * @returns The update's result.
   */
  cutItems(itemIds: readonly string[]): MutationResult<void>;
  /**
   * Adds copies of what was copied, as one update.
   *
   * @param target - Where.
   * @returns The update's result, with the ids of the copies.
   */
  paste(target?: PasteTarget): MutationResult<readonly string[]>;
  /**
   * Adds copies of items, right after them, as one update.
   *
   * @param itemIds - The items.
   * @returns The update's result, with the ids of the copies.
   */
  duplicateItems(itemIds: readonly string[]): MutationResult<readonly string[]>;
  /**
   * @returns Whether there is something to paste.
   */
  canPaste(): boolean;
}

/** What clipboards are read from. */
type ClipboardTimeline = TimelineCore<
  TimelineTrack,
  TimelineItem,
  ClipboardState,
  ClipboardOptions & DefinitionOptions<object, Resolve<ClipboardItemDefinition, AnyRecords>>
> &
  EditingApi;

/**
 * @param timeline - A timeline.
 * @param item - An item.
 * @returns Its extent, open ones lasting no time.
 */
const getSpan = (
  timeline: ClipboardTimeline,
  item: TimelineItem,
): { readonly start: number; readonly end: number } => {
  const extent = timeline.getExtent(item);
  if (extent.kind === "point") return { start: extent.time, end: extent.time };

  return { start: extent.start, end: extent.kind === "interval" ? extent.end : extent.start };
};

/**
 * @param code - A code of {@link CLIPBOARD_CODES}.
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
 * Adds copies of items, in the draft of an update.
 *
 * @param timeline - A timeline.
 * @param draft - The draft.
 * @param items - The items.
 * @param getTarget - Where the copy of each goes.
 * @returns The ids of the copies.
 * @throws TimelineMutationError when one cannot be copied, or there.
 */
const addCopies = (
  timeline: ClipboardTimeline,
  draft: TimelineDraft,
  items: readonly TimelineItem[],
  getTarget: (item: TimelineItem) => MoveTarget,
): readonly string[] =>
  items.map((item) => {
    const definition = timeline.getOption("itemTypes")[item.type];
    if (definition?.copyItem === undefined) {
      return refuse(
        describe(
          CLIPBOARD_CODES.NOT_COPIED,
          `Items of type "${item.type}" are not copied.`,
          item.id,
        ),
      );
    }

    const asked = timeline.getOption("generateCopyId")?.(item.id) ?? item.id;
    let id = asked;
    for (let count = 2; draft.getItem(id) !== undefined; count += 1) id = `${asked}~${count}`;

    const { trackId, start } = getTarget(item);
    definition.copyItem(draft, item, {
      id,
      trackId,
      start: timeline.getTimeAdapter().quantize?.(start) ?? start,
    });

    return id;
  });

/**
 * Clipboard: items copied, as their types mean it.
 *
 * @remarks What is copied is kept as it was: it is pasted even when it is gone since. It is this timeline's
 * own, not the system's.
 */
export const clipboardFeature: TimelineFeature<{
  readonly state: ClipboardState;
  readonly options: ClipboardOptions;
  readonly api: ClipboardApi;
  readonly itemDefinition: ClipboardItemDefinition;
}> = defineTimelineFeature({
  name: "clipboard",
  dependencies: [editingFeature],
  options: featureOptions<ClipboardOptions>(),
  itemDefinition: featureType<ClipboardItemDefinition>(),
  state: {
    clipboard: { initial: (): ClipboardState["clipboard"] => Object.freeze([]), scope: "session" },
  },
  createTimeline: (timeline): ClipboardApi => {
    const getCopied = (itemIds: readonly string[]): readonly TimelineItem[] =>
      itemIds
        .flatMap((id) => timeline.getItem(id) ?? [])
        .filter(({ type }) => timeline.getOption("itemTypes")[type]?.copyItem !== undefined);

    const hold = (items: readonly TimelineItem[]): boolean => {
      if (items.length > 0) timeline.setState("clipboard", Object.freeze(items));

      return items.length > 0;
    };

    return {
      copyItems: (itemIds) => hold(getCopied(itemIds)),
      cutItems: (itemIds) =>
        timeline.batch(() => {
          const items = getCopied(itemIds);
          const result = timeline.removeItems(items.map(({ id }) => id));
          if (result.ok) hold(items);

          return result;
        }),
      paste: ({ time, trackId } = {}) => {
        const items = timeline.getFeatureState("clipboard");

        return timeline.edit("Paste", (draft) => {
          if (items.length === 0) {
            refuse(describe(CLIPBOARD_CODES.EMPTY_CLIPBOARD, "Nothing was copied."));
          }

          const first = Math.min(...items.map((item) => getSpan(timeline, item).start));
          const delta = time === undefined ? 0 : time - first;

          return addCopies(timeline, draft, items, (item) => ({
            trackId: trackId ?? item.trackId,
            start: getSpan(timeline, item).start + delta,
          }));
        });
      },
      duplicateItems: (itemIds) =>
        timeline.edit("Duplicate", (draft) => {
          const items = itemIds.flatMap((id) => draft.getItem(id) ?? []);
          const spans = items.map((item) => getSpan(timeline, item));
          const length =
            Math.max(...spans.map(({ end }) => end)) - Math.min(...spans.map(({ start }) => start));

          return addCopies(timeline, draft, items, (item) => ({
            trackId: item.trackId,
            start: getSpan(timeline, item).start + length,
          }));
        }),
      canPaste: () => timeline.getFeatureState("clipboard").length > 0,
    };
  },
});
