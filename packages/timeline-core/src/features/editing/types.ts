import type {
  Diagnostic,
  MutationResult,
  RecordChange,
  RecordSlots,
  TimelineCore,
  TimelineDraft,
  TimelineItem,
  ContentReader,
} from "../../core/index.ts";

/** Codes of the edits refused. */
export const EDITING_CODES = {
  /** The timeline is only to be read. */
  READ_ONLY: "READ_ONLY",
  /** The type of the item does not support the operation. */
  UNSUPPORTED_OPERATION: "UNSUPPORTED_OPERATION",
  /** A rule keeps the item from being edited so. */
  NOT_EDITABLE: "NOT_EDITABLE",
  /** The track does not accept items of the type. */
  TYPE_NOT_ACCEPTED: "TYPE_NOT_ACCEPTED",
  /** There is no track where the item would go. */
  NO_TRACK: "NO_TRACK",
  /** What is edited changed, or went, since the gesture started. */
  GESTURE_OUTDATED: "GESTURE_OUTDATED",
  /** More items would take the same time than may. */
  TOO_MANY_OVERLAPS: "TOO_MANY_OVERLAPS",
} as const;

/** What can be done to an item. */
export type ItemOperationName = "move" | "resizeStart" | "resizeEnd" | "split" | "remove";

/** Where an item is moved. */
export interface MoveTarget {
  readonly trackId: string;
  /** When it starts. */
  readonly start: number;
}

/**
 * What editing an item of a type means. What is left out is not supported.
 *
 * @typeParam Item - The items.
 * @remarks Each changes a draft, and refuses with `refuse` what cannot be. None is a write of a start and an
 * end: a clip trimmed at its beginning also starts later in its source.
 */
export interface ItemOperations<Item> {
  /**
   * @param draft - The records.
   * @param item - The item, as it is in the draft.
   * @param target - Where to move it.
   */
  move?(draft: TimelineDraft, item: Item, target: MoveTarget): void;
  /**
   * @param draft - The records.
   * @param item - The item.
   * @param time - When it is to start.
   */
  resizeStart?(draft: TimelineDraft, item: Item, time: number): void;
  /**
   * @param draft - The records.
   * @param item - The item.
   * @param time - When it is to end.
   */
  resizeEnd?(draft: TimelineDraft, item: Item, time: number): void;
  /**
   * @param draft - The records.
   * @param item - The item.
   * @param time - When to split it.
   * @returns The ids of its parts, in order.
   */
  split?(draft: TimelineDraft, item: Item, time: number): readonly string[];
  /**
   * @param draft - The records.
   * @param item - The item.
   */
  remove?(draft: TimelineDraft, item: Item): void;
}

/** Members editing reads from item type definitions. */
export interface EditingItemDefinition extends RecordSlots {
  /** What editing items of the type means. */
  readonly operations?: ItemOperations<this["~item"]> | undefined;
}

/** Members editing reads from track type definitions. */
export interface EditingTrackDefinition {
  /** Types of the items that can be put on tracks of the type; any without it. */
  readonly accepts?: readonly string[] | undefined;
}

/**
 * Decides what people can edit.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface EditRule<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param item - An item.
   * @param operation - What to do to it.
   * @param timeline - The timeline.
   * @returns Whether the rule lets it be done. It is when every rule does.
   */
  canEdit(item: TimelineItem, operation: ItemOperationName, timeline: Timeline): boolean;
}

/** An update, as constraints see it. */
export interface ConstraintContext {
  /** The records, as it leaves them. */
  readonly reader: ContentReader;
  /** The items it adds or changes, as it leaves them. */
  readonly items: readonly TimelineItem[];
  /** Every change it makes, in order. */
  readonly changes: readonly RecordChange[];
}

/**
 * Refuses updates, such as those reserving what is not available.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 * @remarks It only reads what an update changes: conflicts among what the application gives stay shown.
 */
export interface EditConstraint<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param context - The update.
   * @param timeline - The timeline, as it is before.
   * @returns Why it is refused; nothing when it is not.
   */
  check(context: ConstraintContext, timeline: Timeline): readonly Diagnostic[];
}

/** An edit being made by a gesture, as transforms see it. */
export interface EditProposal {
  readonly operation: "move" | "resizeStart" | "resizeEnd";
  /** The items edited, as they were when the gesture started. */
  readonly items: readonly TimelineItem[];
  /** The times it moves: starts and ends of items, or the end resized. */
  readonly times: readonly number[];
  /** How far it moves them, as the transforms before this one leave it. */
  readonly delta: number;
}

/**
 * Changes where gestures take items, such as by snapping them.
 *
 * @typeParam Timeline - What it reads of the timeline: its state, options and members.
 */
export interface EditTransform<Timeline extends TimelineCore = TimelineCore> {
  /**
   * @param proposal - The edit.
   * @param timeline - The timeline.
   * @returns How far to move its times.
   */
  transform(proposal: EditProposal, timeline: Timeline): number;
  /**
   * Called when transforms are skipped, and when the gesture ends: what it shows no longer applies.
   *
   * @param timeline - The timeline.
   */
  end?(timeline: Timeline): void;
}

/** Options of the editing feature. */
export interface EditingOptions {
  /** Whether people only read the timeline. The application can still change it, with `update`. */
  readonly readOnly?: boolean | undefined;
  /** Rules deciding what people can edit, by an id of their own; what types support without them. */
  readonly editRules?: Readonly<Record<string, EditRule>> | undefined;
  /** Constraints on every checked update, by an id of their own. */
  readonly constraints?: Readonly<Record<string, EditConstraint>> | undefined;
  /**
   * Transforms of gestures, by an id of their own: the application's, then those features contribute.
   * Each is given what the one before it left; the time unit's own rounding comes last.
   */
  readonly editTransforms?: Readonly<Record<string, EditTransform>> | undefined;
}

/** An edit in progress. */
export interface EditPreview {
  /** The items edited, as they were when the gesture started. */
  readonly origins: readonly TimelineItem[];
  /** What each item concerned would be, by id; `null` for one that would be gone. */
  readonly items: Readonly<Record<string, TimelineItem | null>>;
  /** Why it would be refused; nothing when it would not. */
  readonly diagnostics: readonly Diagnostic[];
}

/** State the editing feature keeps. */
export interface EditingState {
  /** The edit in progress; `null` without one. */
  readonly editPreview: EditPreview | null;
}

/** A gesture editing items: it previews, and makes one update when it ends. */
export interface EditGesture {
  /**
   * @param point - How far it moves times, and tracks; whether transforms are skipped.
   */
  update(point: {
    readonly delta: number;
    /** Track it is over, for a move: each item goes as many tracks further as the one grabbed. */
    readonly trackId?: string | undefined;
    readonly free?: boolean | undefined;
  }): void;
  /**
   * Makes the edit previewed, checked again on the records as they are now.
   *
   * @param options - A key, making edits that share it one step of history, as a held arrow.
   * @returns The update's result.
   */
  end(options?: { readonly mergeKey?: string | undefined }): MutationResult<void>;
  /** Ends without changing anything. */
  cancel(): void;
}

/** Members the editing feature adds to a timeline. */
export interface EditingApi {
  /**
   * @param itemId - Item id.
   * @param operation - What to do to it.
   * @returns Whether its type supports it, and every rule lets it be done.
   */
  canEditItem(itemId: string, operation: ItemOperationName): boolean;
  /**
   * @param itemId - Item id.
   * @param target - Where to move it: what is left out stays as it is.
   * @returns The update's result.
   */
  moveItem(itemId: string, target: Partial<MoveTarget>): MutationResult<void>;
  /**
   * Moves items together: all of them, or none.
   *
   * @param targets - Where to move each, by id.
   * @returns The update's result.
   */
  moveItems(targets: Readonly<Record<string, Partial<MoveTarget>>>): MutationResult<void>;
  /**
   * @param itemId - Item id.
   * @param target - Which end to move, and to when.
   * @returns The update's result.
   */
  resizeItem(
    itemId: string,
    target: { readonly edge: "start" | "end"; readonly time: number },
  ): MutationResult<void>;
  /**
   * @param itemId - Item id.
   * @param time - When to split it.
   * @returns The update's result, with the ids of its parts.
   */
  splitItem(itemId: string, time: number): MutationResult<readonly string[]>;
  /**
   * Removes items together: all of them, or none.
   *
   * @param itemIds - Item ids.
   * @returns The update's result.
   */
  removeItems(itemIds: readonly string[]): MutationResult<void>;
  /**
   * Starts moving items together.
   *
   * @param itemIds - Item ids, the one grabbed first.
   * @returns The gesture. Another one starting cancels it, and so does what it edits changing.
   */
  beginMove(itemIds: readonly string[]): EditGesture;
  /**
   * Starts resizing an item.
   *
   * @param itemId - Item id.
   * @param edge - The end to move.
   * @returns The gesture; see {@link EditingApi.beginMove}.
   */
  beginResize(itemId: string, edge: "start" | "end"): EditGesture;
  /**
   * Makes an update for people, as every member of this feature does: refused when they only read.
   *
   * @typeParam Result - What the recipe returns.
   * @param label - What it does.
   * @param recipe - Changes a draft of the records.
   * @returns The update's result.
   */
  edit<Result>(label: string, recipe: (draft: TimelineDraft) => Result): MutationResult<Result>;
  /**
   * @returns The edit in progress, if there is one.
   */
  getEditPreview(): EditPreview | undefined;
}
