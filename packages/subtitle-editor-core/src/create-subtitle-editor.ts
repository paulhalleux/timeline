import { createStore } from "@ptl/store";
import {
  microseconds,
  defaultSubtitleInspectionOptions,
  validateSubtitleDocument,
  type SubtitleDiagnostic,
  type SubtitleDocument,
  type SubtitleInspectionOptions,
} from "@subtitle/core";
import { subtitleFileExtension } from "@subtitle/format-api";

import type {
  AnalyzeSubtitleExportInput,
  ExportSubtitleInput,
  FormatDetectionSummary,
  OpenSubtitleInput,
  SubtitleEditorDocumentState,
  SubtitleEditorHistoryState,
  SubtitleEditorOptions,
  SubtitleEditorService,
  SubtitleEditorUiState,
} from "./editor-types";
import { executeSubtitleCommand } from "./execute-command";

interface HistoryEntry {
  readonly document: SubtitleDocument;
  readonly operationDiagnostics: readonly SubtitleDiagnostic[];
  readonly revision: number;
  readonly groupId?: string;
}

/** Creates an isolated platform-independent subtitle editor session. */
export const createSubtitleEditor = (options: SubtitleEditorOptions): SubtitleEditorService => {
  const documentState = createStore<SubtitleEditorDocumentState>({
    diagnostics: [],
    dirty: false,
    revision: 0,
  });
  const uiState = createStore<SubtitleEditorUiState>({
    selectedCueIds: [],
    playhead: microseconds(0),
    playing: false,
  });
  const historyState = createStore<SubtitleEditorHistoryState>({
    canUndo: false,
    canRedo: false,
  });
  const undoStack: HistoryEntry[] = [];
  const redoStack: HistoryEntry[] = [];
  let savedRevision = 0;
  let disposed = false;
  let inspectionOptions = defaultSubtitleInspectionOptions;
  let operationDiagnostics: readonly SubtitleDiagnostic[] = [];
  const diagnose = (
    document: SubtitleDocument,
    diagnostics: readonly SubtitleDiagnostic[],
  ): readonly SubtitleDiagnostic[] => {
    const combined = [
      ...diagnostics,
      ...validateSubtitleDocument(document, inspectionOptions).diagnostics,
    ];
    return Object.freeze(
      combined.filter(
        (diagnostic, index) =>
          combined.findIndex(
            (candidate) =>
              candidate.code === diagnostic.code &&
              candidate.message === diagnostic.message &&
              candidate.location?.cueId === diagnostic.location?.cueId &&
              candidate.location?.trackId === diagnostic.location?.trackId,
          ) === index,
      ),
    );
  };

  const assertActive = (): void => {
    if (disposed) throw new TypeError("Subtitle editor has been disposed");
  };
  const updateHistoryState = (): void => {
    historyState.set({
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
    });
  };
  const snapshot = (): HistoryEntry => {
    const state = documentState.get();
    if (!state.document) throw new TypeError("No subtitle document is open");
    return {
      document: state.document,
      operationDiagnostics,
      revision: state.revision,
    };
  };
  const restore = (entry: HistoryEntry): void => {
    operationDiagnostics = entry.operationDiagnostics;
    documentState.set({
      ...documentState.get(),
      document: entry.document,
      diagnostics: diagnose(entry.document, operationDiagnostics),
      revision: entry.revision,
      dirty: entry.revision !== savedRevision,
    });
  };

  const detectFormat = async (input: OpenSubtitleInput): Promise<FormatDetectionSummary> => {
    assertActive();
    const extension = subtitleFileExtension(input.fileName);
    const candidates = options.formats
      .get()
      .filter(
        (format) =>
          !extension ||
          format.extensions.includes(extension) ||
          !input.mimeType ||
          format.mimeTypes.includes(input.mimeType),
      );
    const detected = await Promise.all(
      candidates.map(async (format) => ({
        format,
        result: await format.detect(input),
      })),
    );
    detected.sort((left, right) => right.result.confidence - left.result.confidence);
    return {
      candidates: Object.freeze(detected),
      best: detected.find((candidate) => candidate.result.detected),
    };
  };

  return {
    documentState: documentState.readonly(),
    uiState: uiState.readonly(),
    historyState: historyState.readonly(),
    formats: options.formats,
    detectFormat,
    async open(input) {
      assertActive();
      const format = input.formatId
        ? options.formats.get().find((candidate) => candidate.id === input.formatId)
        : (await detectFormat(input)).best?.format;
      if (!format) {
        throw new TypeError(
          input.formatId
            ? `Unknown subtitle format "${input.formatId}"`
            : `Unable to detect subtitle format for "${input.fileName ?? "input"}"`,
        );
      }
      const imported = await format.parse(input, input.options);
      operationDiagnostics = imported.diagnostics;
      undoStack.length = 0;
      redoStack.length = 0;
      savedRevision = 0;
      documentState.set({
        document: imported.document,
        source: imported.source,
        diagnostics: diagnose(imported.document, operationDiagnostics),
        dirty: false,
        revision: 0,
      });
      const activeTrack = imported.document.tracks[0];
      uiState.set({
        selectedCueIds: [],
        playhead: microseconds(0),
        activeTrackId: activeTrack?.id,
        playing: false,
      });
      updateHistoryState();
      return imported;
    },
    close() {
      assertActive();
      undoStack.length = 0;
      redoStack.length = 0;
      savedRevision = 0;
      operationDiagnostics = [];
      documentState.set({ diagnostics: [], dirty: false, revision: 0 });
      uiState.set({
        selectedCueIds: [],
        playhead: microseconds(0),
        playing: false,
      });
      updateHistoryState();
    },
    execute(command, groupId) {
      assertActive();
      const before = snapshot();
      const operation = executeSubtitleCommand(before.document, command, options.ids);
      if (operation.document === before.document) return;
      operationDiagnostics = operation.diagnostics;
      const previous = undoStack[undoStack.length - 1];
      if (!groupId || previous?.groupId !== groupId) {
        undoStack.push({ ...before, groupId });
      }
      redoStack.length = 0;
      const revision = documentState.get().revision + 1;
      documentState.set({
        ...documentState.get(),
        document: operation.document,
        diagnostics: diagnose(operation.document, operationDiagnostics),
        revision,
        dirty: revision !== savedRevision,
      });
      updateHistoryState();
    },
    undo() {
      assertActive();
      const previous = undoStack.pop();
      if (!previous) return;
      redoStack.push(snapshot());
      restore(previous);
      updateHistoryState();
    },
    redo() {
      assertActive();
      const next = redoStack.pop();
      if (!next) return;
      undoStack.push(snapshot());
      restore(next);
      updateHistoryState();
    },
    markSaved(source) {
      assertActive();
      const state = documentState.get();
      savedRevision = state.revision;
      documentState.set({
        ...state,
        source: source ?? state.source,
        dirty: false,
      });
    },
    analyzeExport(input: AnalyzeSubtitleExportInput) {
      assertActive();
      const document = documentState.get().document;
      if (!document) throw new TypeError("No subtitle document is open");
      return input.format.analyzeExport(document, input.options);
    },
    async export(input: ExportSubtitleInput) {
      assertActive();
      const state = documentState.get();
      if (!state.document) throw new TypeError("No subtitle document is open");
      const analysis = input.format.analyzeExport(state.document, input.options);
      if (analysis.losses.length > 0 && !input.acknowledgeLosses) {
        throw new TypeError("Subtitle export losses must be acknowledged");
      }
      const source = state.source?.formatId === input.format.id ? state.source : undefined;
      return input.format.serialize({ document: state.document, source }, input.options);
    },
    setSelection(cueIds, focusedCueId) {
      assertActive();
      uiState.set({
        ...uiState.get(),
        selectedCueIds: Object.freeze([...cueIds]),
        focusedCueId,
      });
    },
    setPlayhead(playhead) {
      assertActive();
      uiState.set({
        ...uiState.get(),
        playhead: microseconds(Math.max(0, playhead)),
      });
    },
    setActiveTrack(activeTrackId) {
      assertActive();
      uiState.set({ ...uiState.get(), activeTrackId });
    },
    setPlaying(playing) {
      assertActive();
      uiState.set({ ...uiState.get(), playing });
    },
    setInspectionOptions(options: SubtitleInspectionOptions) {
      assertActive();
      inspectionOptions = Object.freeze({ ...options });
      const state = documentState.get();
      if (!state.document) return;
      documentState.set({
        ...state,
        diagnostics: diagnose(state.document, operationDiagnostics),
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      documentState.dispose();
      uiState.dispose();
      historyState.dispose();
    },
  };
};
