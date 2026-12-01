/** Indicates that an action token is not registered in the platform instance. */
export class UnknownActionError extends Error {
  /** Identifier of the unavailable action. */
  readonly actionId: string;

  /** Creates an unavailable action diagnostic. */
  constructor(actionId: string) {
    super(`Unknown action "${actionId}"`);
    this.name = "UnknownActionError";
    this.actionId = actionId;
  }
}

/** Indicates that two active action definitions use the same identifier. */
export class DuplicateActionError extends Error {
  /** Duplicated action identifier. */
  readonly actionId: string;
  /** Plugin that already owns the identifier. */
  readonly existingOwnerId: string;
  /** Plugin attempting to register the duplicate identifier. */
  readonly newOwnerId: string;

  /** Creates a duplicate action diagnostic. */
  constructor(actionId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Action "${actionId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateActionError";
    this.actionId = actionId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that execution was rejected by the action's enabled condition. */
export class ActionDisabledError extends Error {
  /** Identifier of the disabled action. */
  readonly actionId: string;

  /** Creates a disabled execution diagnostic. */
  constructor(actionId: string) {
    super(`Action "${actionId}" is disabled`);
    this.name = "ActionDisabledError";
    this.actionId = actionId;
  }
}
