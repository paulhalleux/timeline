import type { Diagnostic } from "./diagnostics.ts";

/**
 * Thrown when records, or the value of a feature's state, cannot be accepted: a repeated id, an item
 * of an unknown track, a record of an undefined type, a refused payload.
 *
 * @remarks Nothing of the change is kept.
 */
export class TimelineDataError extends Error {
  /** Every problem found. */
  readonly diagnostics: readonly Diagnostic[];

  /**
   * @param diagnostics - Problems found; the first one's message becomes the error message.
   */
  constructor(diagnostics: readonly Diagnostic[]) {
    super(diagnostics[0]?.message ?? "The data was refused.");
    this.name = "TimelineDataError";
    this.diagnostics = diagnostics;
  }
}

/**
 * Thrown to refuse an update: a record that does not exist, an item that cannot be moved there.
 *
 * @remarks Recipes throw it inside `timeline.update`, which catches it, keeps nothing of the update, and
 * returns the diagnostics.
 */
export class TimelineMutationError extends Error {
  /** Every problem found. */
  readonly diagnostics: readonly Diagnostic[];

  /**
   * @param diagnostics - Problems found; the first one's message becomes the error message.
   */
  constructor(diagnostics: readonly Diagnostic[]) {
    super(diagnostics[0]?.message ?? "The change was refused.");
    this.name = "TimelineMutationError";
    this.diagnostics = diagnostics;
  }
}

/**
 * Thrown when the timeline is used in a way it does not support, such as a state no feature keeps,
 * a range that is empty, or an item that does not exist.
 *
 * @remarks It signals a bug in the calling code.
 */
export class TimelineUsageError extends Error {
  /**
   * @param message - What the caller did wrong.
   */
  constructor(message: string) {
    super(message);
    this.name = "TimelineUsageError";
  }
}

/**
 * Thrown when a timeline is created with definitions that do not fit together: features listed twice
 * or before one they depend on, a type or a state declared twice, contributions that cannot be
 * combined, or two members of the same name.
 *
 * @remarks It signals a programming error in how the timeline is set up, never a problem with its
 * data.
 */
export class TimelineDefinitionError extends Error {
  /**
   * @param message - What does not fit.
   */
  constructor(message: string) {
    super(message);
    this.name = "TimelineDefinitionError";
  }
}
