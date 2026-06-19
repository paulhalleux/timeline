/** Indicates that a shortcut token is unavailable in the platform instance. */
export class UnknownShortcutError extends Error {
  readonly shortcutId: string;

  constructor(shortcutId: string) {
    super(`Unknown shortcut "${shortcutId}"`);
    this.name = "UnknownShortcutError";
    this.shortcutId = shortcutId;
  }
}

/** Indicates that two active shortcuts use the same identifier. */
export class DuplicateShortcutError extends Error {
  readonly shortcutId: string;
  readonly existingOwnerId: string;
  readonly newOwnerId: string;

  constructor(shortcutId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Shortcut "${shortcutId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateShortcutError";
    this.shortcutId = shortcutId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that one element scope was mounted more than once. */
export class DuplicateShortcutScopeRegistrationError extends Error {
  readonly scopeId: string;

  constructor(scopeId: string) {
    super(`Shortcut scope "${scopeId}" already has an active element`);
    this.name = "DuplicateShortcutScopeRegistrationError";
    this.scopeId = scopeId;
  }
}
