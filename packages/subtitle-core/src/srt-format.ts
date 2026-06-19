import { createSubtitleDocument } from "./subtitle-document";
import type { SubtitleFormat } from "./subtitle-format";
import type { SubtitleDocument } from "./subtitle-types";

const parseTime = (value: string): number => {
  const timestamp = value.trim().split(/\s+/)[0] ?? "";
  const match = timestamp.match(/^(\d+):(\d{2}):(\d{2})(?:[,.](\d{1,3}))?$/);
  if (!match) throw new TypeError(`Invalid SRT timestamp "${value}"`);
  const milliseconds = Number((match[4] ?? "0").padEnd(3, "0"));
  return (
    Number(match[1]) * 3_600_000 +
    Number(match[2]) * 60_000 +
    Number(match[3]) * 1_000 +
    milliseconds
  );
};

const formatTime = (milliseconds: number): string => {
  const value = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(value / 3_600_000);
  const minutes = Math.floor((value % 3_600_000) / 60_000);
  const seconds = Math.floor((value % 60_000) / 1_000);
  const millis = value % 1_000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
};

/** Built-in SubRip codec usable directly or through platform format extensions. */
export const srtFormat: SubtitleFormat = Object.freeze({
  id: "subtitle.srt",
  label: "SubRip",
  extensions: Object.freeze(["srt"]),
  parse(input: string, options: { readonly id: string; readonly title: string }) {
    const normalizedInput = input
      .replace(/^\uFEFF/, "")
      .replaceAll("\r\n", "\n")
      .replaceAll("\r", "\n")
      .trim()
      .split(/\n{2,}/)
      .map((block) => block.trim())
      .filter((block) => block.length > 0);
    if (normalizedInput.length === 0) {
      throw new TypeError("SRT document does not contain any cues.");
    }
    const cues = normalizedInput.map((block) => {
      const lines = block.split("\n");
      const timingIndex = lines.findIndex((line) => line.includes("-->"));
      if (timingIndex < 0) throw new TypeError("SRT cue is missing timing.");
      const [start, end] = lines[timingIndex]!.split("-->", 2).map((part) => part.trim());
      if (!start || !end) {
        throw new TypeError("SRT cue has incomplete timing.");
      }
      return {
        startMs: parseTime(start),
        endMs: parseTime(end),
        text: lines
          .slice(timingIndex + 1)
          .join("\n")
          .trim(),
      };
    });
    return createSubtitleDocument({ ...options, cues });
  },
  serialize(document: SubtitleDocument) {
    return `${document.cues
      .map(
        (cue, index) =>
          `${index + 1}\n${formatTime(cue.startMs)} --> ${formatTime(cue.endMs)}\n${cue.text}`,
      )
      .join("\n\n")}\n`;
  },
});
