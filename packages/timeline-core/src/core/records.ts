/**
 * An identified row of temporal entities: plain, serializable data.
 *
 * @typeParam Type - Track type key.
 * @typeParam Data - Payload of tracks of that type.
 * @remarks Treat `data` as immutable: give the timeline another record to change it.
 */
export interface TimelineTrack<Type extends string = string, Data = unknown> {
  /** Identity, unique among the timeline's tracks. */
  readonly id: string;
  /** Track type key. */
  readonly type: Type;
  /** Domain payload. */
  readonly data: Data;
}

/**
 * An identified temporal entity on one track: plain, serializable data.
 *
 * @typeParam Type - Item type key.
 * @typeParam Data - Payload of items of that type.
 * @remarks It has no start and no end of its own: its type's definition says what time it takes.
 */
export interface TimelineItem<Type extends string = string, Data = unknown> {
  /** Identity, unique among the timeline's items, whatever their track. */
  readonly id: string;
  /** Item type key. */
  readonly type: Type;
  /** Id of the track it is on. */
  readonly trackId: string;
  /** Domain payload. */
  readonly data: Data;
}

/** A finite, non-empty range, in the timeline's time unit. */
export interface TimeRange {
  readonly start: number;
  readonly end: number;
}

/** The time an item takes, as its definition declares it. */
export type TemporalExtent =
  | { readonly kind: "point"; readonly time: number }
  /** Half-open: `[start, end)`. */
  | { readonly kind: "interval"; readonly start: number; readonly end: number }
  /** Not ended yet. */
  | { readonly kind: "open"; readonly start: number };

/**
 * An extent with both bounds known: an open one ends where its timeline says it is known to extend,
 * or at its own start when that is unknown or earlier.
 */
export interface ResolvedExtent {
  readonly kind: TemporalExtent["kind"];
  readonly start: number;
  readonly end: number;
}
