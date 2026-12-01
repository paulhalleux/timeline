/** Indicates that two active context definitions use the same identifier. */
export class DuplicateContextKeyIdError extends Error {
  /** Duplicated context-key identifier. */
  readonly keyId: string;
  /** Plugin that already owns the identifier. */
  readonly existingOwnerId: string;
  /** Plugin attempting to expose the duplicate identifier. */
  readonly newOwnerId: string;
  /** Default value of the existing definition. */
  readonly existingDefault: unknown;
  /** Default value of the new definition. */
  readonly newDefault: unknown;

  /** Creates a duplicate context-key diagnostic. */
  constructor(
    keyId: string,
    existingOwnerId: string,
    newOwnerId: string,
    existingDefault: unknown,
    newDefault: unknown,
  ) {
    super(`Context key "${keyId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateContextKeyIdError";
    this.keyId = keyId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
    this.existingDefault = existingDefault;
    this.newDefault = newDefault;
  }
}
