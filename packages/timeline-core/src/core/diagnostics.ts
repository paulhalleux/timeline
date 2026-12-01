/** How serious a diagnostic is. */
export type DiagnosticSeverity = "error" | "warning" | "info";

/**
 * One problem found in a timeline.
 *
 * @remarks Match on `code`, never on `message`: codes are a compatibility contract, messages are for
 * people.
 */
export interface Diagnostic {
  /** Stable identifier of the problem, such as `"DUPLICATE_ID"`. */
  readonly code: string;
  /** Human-readable explanation. */
  readonly message: string;
  /** How serious the problem is. */
  readonly severity: DiagnosticSeverity;
  /** Track the problem is about. */
  readonly track?: string;
  /** Item the problem is about. */
  readonly item?: string;
}

/** Codes of the problems for which the kernel refuses updates. */
export const MUTATION_CODES = {
  /** A record to change does not exist. */
  NOT_FOUND: "NOT_FOUND",
  /** A track to remove has items. */
  TRACK_NOT_EMPTY: "TRACK_NOT_EMPTY",
  /** The records are the application's, which takes no changes of them. */
  CONTENT_NOT_OWNED: "CONTENT_NOT_OWNED",
} as const;

/** Codes of the problems for which the kernel refuses data. */
export const DATA_CODES = {
  /** Two tracks, or two items, have the same id. */
  DUPLICATE_ID: "DUPLICATE_ID",
  /** An item is on a track that does not exist. */
  UNKNOWN_TRACK: "UNKNOWN_TRACK",
  /** A record is of a type no feature declares. */
  UNKNOWN_TYPE: "UNKNOWN_TYPE",
  /** A schema refused a payload. */
  INVALID_DATA: "INVALID_DATA",
  /** An extent is not finite, or ends before it starts. */
  INVALID_EXTENT: "INVALID_EXTENT",
  /** A schema refused the value of a feature's state. */
  INVALID_STATE: "INVALID_STATE",
} as const;
