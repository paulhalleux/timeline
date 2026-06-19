/** Indicates that a settings definition is unavailable. */
export class UnknownSettingDefinitionError extends Error {
  readonly definitionId: string;

  constructor(definitionId: string) {
    super(`Unknown settings definition "${definitionId}"`);
    this.name = "UnknownSettingDefinitionError";
    this.definitionId = definitionId;
  }
}

/** Indicates that two settings definitions share an active identifier. */
export class DuplicateSettingsDefinitionError extends Error {
  readonly definitionId: string;
  readonly existingOwnerId: string;
  readonly newOwnerId: string;

  constructor(definitionId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Settings definition "${definitionId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateSettingsDefinitionError";
    this.definitionId = definitionId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}
