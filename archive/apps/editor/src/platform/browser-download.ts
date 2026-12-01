import type { SubtitleExportResult } from "@subtitle/format-api";

/** Downloads serialized subtitle bytes through a temporary browser object URL. */
export const downloadSubtitleExport = (result: SubtitleExportResult, baseName: string): void => {
  const bytes = Uint8Array.from(result.bytes);
  const blob = new Blob([bytes.buffer], { type: result.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${baseName.replace(/\.[^.]+$/, "")}.${result.fileExtension}`;
  anchor.click();
  URL.revokeObjectURL(url);
};

/** Downloads menu results that match the subtitle export result contract. */
export const downloadMenuExportResult = (result: unknown): void => {
  if (
    typeof result !== "object" ||
    result === null ||
    !("bytes" in result) ||
    !(result.bytes instanceof Uint8Array) ||
    !("mimeType" in result) ||
    typeof result.mimeType !== "string" ||
    !("fileExtension" in result) ||
    typeof result.fileExtension !== "string"
  ) {
    return;
  }
  downloadSubtitleExport(result as SubtitleExportResult, "subtitles");
};
