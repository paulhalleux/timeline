import type { TimelineItem, TimelineTrack } from "./records.ts";

/**
 * What the types a feature declares can leave for each timeline to fill in with its own records:
 *
 * ```ts
 * interface HierarchyOptions extends RecordSlots {
 *   getTrackParent?(track: this["~track"]): string | undefined;
 * }
 * ```
 *
 * @remarks Write members taking records as methods, so that a timeline of typed records fits where
 * any timeline is expected.
 */
export interface RecordSlots {
  /** A track of the timeline, or of the type being defined. */
  readonly "~track"?: unknown;
  /** An item of the timeline, or of the type being defined. */
  readonly "~item"?: unknown;
}

/** Any records, as the code of a feature sees them. */
export interface AnyRecords {
  readonly "~track": TimelineTrack;
  readonly "~item": TimelineItem;
}

/**
 * Fills in the slots of a type.
 *
 * @typeParam Declared - A type that may extend {@link RecordSlots}.
 * @typeParam Records - The records to fill in.
 */
export type Resolve<Declared, Records> = {
  [Key in keyof Declared as Key extends keyof RecordSlots ? never : Key]: (Declared & Records)[Key &
    keyof (Declared & Records)];
};
