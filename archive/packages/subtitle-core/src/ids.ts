type BrandedId<TBrand extends string> = string & {
  readonly __brand: TBrand;
};

/** Stable identifier for a subtitle document. */
export type SubtitleDocumentId = BrandedId<"SubtitleDocumentId">;
/** Stable identifier for a subtitle track. */
export type SubtitleTrackId = BrandedId<"SubtitleTrackId">;
/** Stable identifier for a subtitle cue. */
export type SubtitleCueId = BrandedId<"SubtitleCueId">;
/** Stable identifier for a named subtitle style. */
export type SubtitleStyleId = BrandedId<"SubtitleStyleId">;
/** Stable identifier for a subtitle presentation region. */
export type SubtitleRegionId = BrandedId<"SubtitleRegionId">;
/** Stable identifier for a subtitle attachment. */
export type SubtitleAttachmentId = BrandedId<"SubtitleAttachmentId">;

const brandedId = <TId extends string>(value: string, kind: string): TId => {
  if (value.trim().length === 0) throw new TypeError(`${kind} must not be empty`);
  return value as TId;
};

/** Creates a validated document identifier. */
export const subtitleDocumentId = (value: string): SubtitleDocumentId =>
  brandedId(value, "Subtitle document ID");
/** Creates a validated track identifier. */
export const subtitleTrackId = (value: string): SubtitleTrackId =>
  brandedId(value, "Subtitle track ID");
/** Creates a validated cue identifier. */
export const subtitleCueId = (value: string): SubtitleCueId => brandedId(value, "Subtitle cue ID");
/** Creates a validated named-style identifier. */
export const subtitleStyleId = (value: string): SubtitleStyleId =>
  brandedId(value, "Subtitle style ID");
/** Creates a validated region identifier. */
export const subtitleRegionId = (value: string): SubtitleRegionId =>
  brandedId(value, "Subtitle region ID");
/** Creates a validated attachment identifier. */
export const subtitleAttachmentId = (value: string): SubtitleAttachmentId =>
  brandedId(value, "Subtitle attachment ID");
