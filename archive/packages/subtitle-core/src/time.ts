/** Integer microsecond timestamp used by all canonical subtitle entities. */
export type SubtitleTime = number & { readonly __brand: "SubtitleTime" };

/** Rational frame rate used for frame-to-time conversion. */
export interface FrameRate {
  readonly numerator: number;
  readonly denominator: number;
  readonly dropFrame?: boolean;
}

/** Half-open cue interval represented in canonical microseconds. */
export interface CueTiming {
  readonly start: SubtitleTime;
  readonly end: SubtitleTime;
}

/** Converts and rounds a numeric microsecond value to canonical time. */
export const microseconds = (value: number): SubtitleTime => {
  if (!Number.isFinite(value)) throw new TypeError("Subtitle time must be finite");
  return Math.round(value) as SubtitleTime;
};

/** Converts milliseconds to canonical microseconds. */
export const milliseconds = (value: number): SubtitleTime => microseconds(value * 1_000);
/** Converts seconds to canonical microseconds. */
export const seconds = (value: number): SubtitleTime => microseconds(value * 1_000_000);
/** Converts a frame index at a rational frame rate to canonical time. */
export const frames = (frame: number, frameRate: FrameRate): SubtitleTime => {
  if (
    !Number.isInteger(frameRate.numerator) ||
    !Number.isInteger(frameRate.denominator) ||
    frameRate.numerator <= 0 ||
    frameRate.denominator <= 0
  ) {
    throw new TypeError("Frame rate must be a positive rational value");
  }
  return microseconds((frame * frameRate.denominator * 1_000_000) / frameRate.numerator);
};

/** Returns the duration of a cue interval. */
export const duration = (timing: CueTiming): SubtitleTime =>
  microseconds(timing.end - timing.start);
/** Tests whether a time falls within a half-open cue interval. */
export const containsTime = (timing: CueTiming, time: SubtitleTime): boolean =>
  time >= timing.start && time < timing.end;
/** Tests whether two half-open cue intervals overlap. */
export const overlaps = (left: CueTiming, right: CueTiming): boolean =>
  left.start < right.end && right.start < left.end;
/** Shifts a cue interval while clamping its start to zero. */
export const shiftTiming = (timing: CueTiming, delta: SubtitleTime): CueTiming => {
  const start = microseconds(Math.max(0, timing.start + delta));
  return Object.freeze({
    start,
    end: microseconds(start + duration(timing)),
  });
};
/** Fits a cue interval inside bounds while preserving duration where possible. */
export const clampTiming = (timing: CueTiming, bounds: CueTiming): CueTiming => {
  const cueDuration = duration(timing);
  const maximumStart = Math.max(bounds.start, bounds.end - cueDuration);
  const start = microseconds(Math.min(Math.max(timing.start, bounds.start), maximumStart));
  return Object.freeze({
    start,
    end: microseconds(Math.min(bounds.end, start + cueDuration)),
  });
};
