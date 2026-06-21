import {
  addCue,
  applyCueStyle,
  mergeCues,
  moveCues,
  replaceSubtitleText,
  removeCues,
  shiftCues,
  sortTrackCues,
  splitCue,
  updateCueContent,
  updateCueProperties,
  updateCueTiming,
  updateDocumentMetadata,
  updateTrackProperties,
  type SubtitleDocument,
  type SubtitleIdGenerator,
  type SubtitleOperationResult,
} from "@subtitle/core";

import type { SubtitleEditorCommand } from "./editor-types";

/** Executes one typed editor command through canonical pure operations. */
export const executeSubtitleCommand = (
  document: SubtitleDocument,
  command: SubtitleEditorCommand,
  ids: SubtitleIdGenerator,
): SubtitleOperationResult => {
  switch (command.type) {
    case "add-cue":
      return addCue(document, command.trackId, command.cue);
    case "delete-cues":
      return removeCues(document, command.cueIds);
    case "update-cue-timing":
      return updateCueTiming(document, command.cueId, command.timing);
    case "update-cue-content":
      return updateCueContent(document, command.cueId, command.content);
    case "update-cue-properties":
      return updateCueProperties(document, command.cueId, command.properties);
    case "update-document-metadata":
      return updateDocumentMetadata(document, command.metadata);
    case "update-track-properties":
      return updateTrackProperties(document, command.trackId, command.properties);
    case "replace-text":
      return replaceSubtitleText(document, command.options);
    case "split-cue":
      return splitCue(document, command.cueId, command.at, ids);
    case "merge-cues":
      return mergeCues(document, command.cueIds);
    case "move-cues":
      return moveCues(document, command.cueIds, command.trackId, command.index);
    case "apply-style":
      return applyCueStyle(document, command.cueIds, command.styleId);
    case "shift-cues":
      return shiftCues(document, command.cueIds, command.delta);
    case "sort-track":
      return sortTrackCues(document, command.trackId);
  }
};
