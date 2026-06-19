import type { SubtitleExtensionMap } from "./extensions";
import type { SubtitleRegionId, SubtitleStyleId } from "./ids";

/** Validated hexadecimal subtitle color. */
export type SubtitleColor = string & { readonly __brand: "SubtitleColor" };
/** Creates a validated six- or eight-digit hexadecimal subtitle color. */
export const subtitleColor = (value: string): SubtitleColor => {
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value)) {
    throw new TypeError(`Invalid subtitle color "${value}"`);
  }
  return value as SubtitleColor;
};

/** Length used by subtitle presentation and inline styling. */
export interface SubtitleLength {
  readonly value: number;
  readonly unit: "px" | "%" | "em";
}

/** Absolute or percentage subtitle position. */
export interface SubtitlePosition {
  readonly value: number;
  readonly unit: "px" | "%";
}

/** Format-independent inline text styling. */
export interface InlineCueStyle {
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly strikeThrough?: boolean;
  readonly foregroundColor?: SubtitleColor;
  readonly backgroundColor?: SubtitleColor;
  readonly fontFamily?: string;
  readonly fontSize?: SubtitleLength;
  readonly opacity?: number;
}

/** Declarations stored by a named subtitle style. */
export type SubtitleStyleDeclarations = InlineCueStyle;

/** Named style with optional inheritance. */
export interface SubtitleStyle {
  readonly id: SubtitleStyleId;
  readonly name?: string;
  readonly basedOn?: SubtitleStyleId;
  readonly declarations: SubtitleStyleDeclarations;
  readonly extensions: SubtitleExtensionMap;
}

/** Cue-level alignment, position, size, and writing direction. */
export interface CuePresentationSettings {
  readonly horizontalAlign?: "start" | "center" | "end";
  readonly verticalAlign?: "top" | "middle" | "bottom";
  readonly position?: {
    readonly x?: SubtitlePosition;
    readonly y?: SubtitlePosition;
  };
  readonly size?: {
    readonly width?: SubtitleLength;
    readonly height?: SubtitleLength;
  };
  readonly writingMode?: "horizontal" | "vertical-rl" | "vertical-lr";
  readonly direction?: "ltr" | "rtl" | "auto";
}

/** Reusable presentation region referenced by cues. */
export interface SubtitleRegion {
  readonly id: SubtitleRegionId;
  readonly position?: {
    readonly x?: SubtitlePosition;
    readonly y?: SubtitlePosition;
  };
  readonly size?: {
    readonly width?: SubtitleLength;
    readonly height?: SubtitleLength;
  };
  readonly overflow?: "visible" | "hidden";
  readonly writingMode?: "horizontal" | "vertical-rl" | "vertical-lr";
  readonly extensions: SubtitleExtensionMap;
}
