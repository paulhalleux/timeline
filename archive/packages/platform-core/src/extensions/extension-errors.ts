/** Indicates that an extension point is unavailable in the platform instance. */
export class UnknownExtensionPointError extends Error {
  /** Identifier of the unavailable extension point. */
  readonly pointId: string;

  /** Creates an unavailable extension-point diagnostic. */
  constructor(pointId: string) {
    super(`Unknown extension point "${pointId}"`);
    this.name = "UnknownExtensionPointError";
    this.pointId = pointId;
  }
}

/** Indicates that two active point definitions use the same identifier. */
export class DuplicateExtensionPointIdError extends Error {
  /** Duplicated extension-point identifier. */
  readonly pointId: string;
  /** Plugin that already owns the identifier. */
  readonly existingOwnerId: string;
  /** Plugin attempting to expose the duplicate identifier. */
  readonly newOwnerId: string;

  /** Creates a duplicate extension-point diagnostic. */
  constructor(pointId: string, existingOwnerId: string, newOwnerId: string) {
    super(`Extension point "${pointId}" is already owned by plugin "${existingOwnerId}"`);
    this.name = "DuplicateExtensionPointIdError";
    this.pointId = pointId;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that a keyed contribution conflicts with an existing value. */
export class DuplicateExtensionContributionError extends Error {
  /** Extension point receiving the conflicting contribution. */
  readonly pointId: string;
  /** Duplicated contribution key. */
  readonly key: string;
  /** Plugin owning the existing contribution. */
  readonly existingOwnerId: string;
  /** Plugin attempting to add the conflicting contribution. */
  readonly newOwnerId: string;

  /** Creates a duplicate contribution diagnostic. */
  constructor(pointId: string, key: string, existingOwnerId: string, newOwnerId: string) {
    super(`Extension point "${pointId}" already has key "${key}" from plugin "${existingOwnerId}"`);
    this.name = "DuplicateExtensionContributionError";
    this.pointId = pointId;
    this.key = key;
    this.existingOwnerId = existingOwnerId;
    this.newOwnerId = newOwnerId;
  }
}

/** Indicates that one derived result contains the same reconciliation key twice. */
export class DuplicateDerivedContributionKeyError extends Error {
  /** Identifier of the derived contribution. */
  readonly derivedId: string;
  /** Duplicated reconciliation key. */
  readonly key: string;

  /** Creates a duplicate derived-key diagnostic. */
  constructor(derivedId: string, key: string) {
    super(`Derived contribution "${derivedId}" produced duplicate key "${key}"`);
    this.name = "DuplicateDerivedContributionKeyError";
    this.derivedId = derivedId;
    this.key = key;
  }
}

/** Wraps a failed derivation with stable source and projection identifiers. */
export class DerivedContributionError extends Error {
  /** Identifier of the derived contribution. */
  readonly derivedId: string;
  /** Identifier of the source point, or a store source label. */
  readonly sourceId: string;
  /** Original derivation or reconciliation failure. */
  override readonly cause: unknown;

  /** Creates a derived-contribution failure diagnostic. */
  constructor(derivedId: string, sourceId: string, cause: unknown) {
    super(`Derived contribution "${derivedId}" failed from source "${sourceId}"`, { cause });
    this.name = "DerivedContributionError";
    this.derivedId = derivedId;
    this.sourceId = sourceId;
    this.cause = cause;
  }
}
