import { TimelineUsageError } from "../core/errors.ts";

/** How many frames a second has, exactly: 30000/1001 is not 29.97. */
export interface FrameRate {
  readonly numerator: number;
  readonly denominator: number;
}

/** How frames are numbered. */
export interface TimecodeFormat {
  readonly frameRate: FrameRate;
  /**
   * Whether some numbers are skipped, so that timecodes keep up with clocks; not by default. No frame is:
   * it is only for rates of 30000/1001 and 60000/1001.
   */
  readonly dropFrame?: boolean;
}

/**
 * @param rate - A frame rate.
 * @returns How many numbers a second of timecode has.
 */
export const getNominalRate = ({ numerator, denominator }: FrameRate): number =>
  Math.round(numerator / denominator);

/**
 * @param format - How frames are numbered.
 * @throws TimelineUsageError when it is not a way frames are.
 */
export const assertTimecodeFormat = ({ frameRate, dropFrame = false }: TimecodeFormat): void => {
  const { numerator, denominator } = frameRate;
  const isWhole = [numerator, denominator].every((part) => Number.isSafeInteger(part) && part > 0);
  if (!isWhole || numerator < denominator) {
    throw new TimelineUsageError(`${numerator}/${denominator} is not a frame rate.`);
  }

  const nominal = getNominalRate(frameRate);
  const canDrop = denominator === 1_001 && (nominal === 30 || nominal === 60);
  if (dropFrame && !canDrop) {
    throw new TimelineUsageError(
      `Frames are numbered without drops at ${numerator}/${denominator}.`,
    );
  }
};

/** How numbers are skipped. */
interface Drops {
  /** Numbers of a second. */
  readonly nominal: number;
  /** Numbers skipped at the start of each minute, but every tenth. */
  readonly count: number;
  /** Frames of a minute that skips some. */
  readonly perMinute: number;
  /** Frames of ten minutes. */
  readonly perTenMinutes: number;
}

/**
 * @param format - How frames are numbered.
 * @returns How numbers are skipped.
 */
const getDrops = ({ frameRate, dropFrame = false }: TimecodeFormat): Drops => {
  const nominal = getNominalRate(frameRate);
  const count = dropFrame ? nominal / 15 : 0;

  return {
    nominal,
    count,
    perMinute: nominal * 60 - count,
    perTenMinutes: nominal * 600 - count * 9,
  };
};

/**
 * Numbers a frame: without drops, its number is its index.
 *
 * @param frame - Index of a frame, not negative.
 * @param format - How frames are numbered.
 * @returns Its number.
 */
const getFrameNumber = (frame: number, format: TimecodeFormat): number => {
  const { count, perMinute, perTenMinutes } = getDrops(format);
  if (count === 0) return frame;

  const tens = Math.floor(frame / perTenMinutes);
  const rest = frame % perTenMinutes;
  // The first minute of ten skips none.
  const minutes = rest < count ? 0 : Math.floor((rest - count) / perMinute);

  return frame + count * 9 * tens + count * minutes;
};

/**
 * Finds the frame with a number.
 *
 * @param number - A number, not negative.
 * @param format - How frames are numbered.
 * @returns Index of the frame; that of the next one when the number is skipped.
 */
const getFrameIndex = (number: number, format: TimecodeFormat): number => {
  const { nominal, count } = getDrops(format);
  if (count === 0) return number;

  const perMinute = nominal * 60;
  const minutes = Math.floor(number / perMinute);
  const isSkipped = minutes % 10 !== 0 && number % perMinute < count;
  const numbered = isSkipped ? minutes * perMinute + count : number;

  return numbered - count * (minutes - Math.floor(minutes / 10));
};

/**
 * Finds the frame nearest to the numbers that are multiples of a step, for ticks to be at round timecodes.
 *
 * @param frame - Index of a frame.
 * @param step - The step, in numbers.
 * @param format - How frames are numbered.
 * @returns The first multiple whose frame is not before.
 */
export const getNextMultiple = (frame: number, step: number, format: TimecodeFormat): number => {
  const number = frame < 0 ? -getFrameNumber(-frame, format) : getFrameNumber(frame, format);

  return Math.ceil(number / step) * step;
};

/**
 * @param number - A number, that may be negative.
 * @param format - How frames are numbered.
 * @returns Index of the frame with that number; that of the next one when the number is skipped.
 */
export const getNumberedFrame = (number: number, format: TimecodeFormat): number =>
  number < 0 ? -getFrameIndex(-number, format) : getFrameIndex(number, format);

/**
 * @param value - A whole number.
 * @returns The number, in two digits at least.
 */
const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * Writes the timecode of a frame.
 *
 * @param frame - Index of a frame; the nearest one is taken.
 * @param format - How frames are numbered.
 * @returns Its timecode, as `"01:00:00:00"`, with `;` before the frames when numbers are skipped.
 */
export const formatTimecode = (frame: number, format: TimecodeFormat): string => {
  const index = Math.round(Math.abs(frame));
  const number = getFrameNumber(index, format);
  const { nominal } = getDrops(format);
  const seconds = Math.floor(number / nominal);
  const sign = frame < 0 && index > 0 ? "-" : "";
  const separator = format.dropFrame === true ? ";" : ":";
  const parts = [Math.floor(seconds / 3_600), Math.floor(seconds / 60) % 60, seconds % 60];

  return `${sign}${parts.map(pad).join(":")}${separator}${pad(number % nominal)}`;
};

const TIMECODE = /^(-)?(\d{1,3}):([0-5]\d):([0-5]\d)[:;.](\d{2})$/;

/**
 * Reads a timecode.
 *
 * @param timecode - A timecode, as {@link formatTimecode} writes it.
 * @param format - How frames are numbered.
 * @returns Index of its frame; `undefined` when it is no timecode, or a number that is skipped.
 */
export const parseTimecode = (timecode: string, format: TimecodeFormat): number | undefined => {
  const match = TIMECODE.exec(timecode.trim());
  if (match === null) return undefined;

  const [, sign, hours = "", minutes = "", seconds = "", frames = ""] = match;
  const { nominal } = getDrops(format);
  if (Number(frames) >= nominal) return undefined;

  const total = Number(hours) * 3_600 + Number(minutes) * 60 + Number(seconds);
  const number = total * nominal + Number(frames);
  const index = getFrameIndex(number, format);
  if (getFrameNumber(index, format) !== number) return undefined;

  return sign === undefined || index === 0 ? index : -index;
};

/**
 * @param frame - Index of a frame.
 * @param rate - The frame rate.
 * @returns When it starts, in seconds.
 */
export const framesToSeconds = (frame: number, { numerator, denominator }: FrameRate): number =>
  (frame * denominator) / numerator;

/** How far before its start a frame is taken, in frames, as times of media are not exact. */
const FRAME_TOLERANCE = 1e-4;

/**
 * @param seconds - A time, in seconds.
 * @param rate - The frame rate.
 * @returns Index of the frame shown then.
 */
export const secondsToFrame = (seconds: number, { numerator, denominator }: FrameRate): number =>
  Math.floor((seconds * numerator) / denominator + FRAME_TOLERANCE) + 0;
