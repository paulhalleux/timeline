import { createStore } from "@ptl/store";
import { createAction, createExtensionPoint, createPlugin } from "@ptl/platform-core";
import {
  createSubtitleDocument,
  insertCue,
  removeCue,
  srtFormat,
  updateCue,
  type SubtitleCue,
  type SubtitleDocument,
  type SubtitleFormat,
} from "@subtitle/core";

import type {
  MediaImportInput,
  SubtitleEditorState,
  SubtitleImportInput,
  SubtitleMediaImporter,
} from "./editor-types";

/** Contributed subtitle serialization formats. */
export const subtitleFormats = createExtensionPoint<SubtitleFormat>({
  id: "subtitle-editor.formats",
  key: (format) => format.id,
  duplicates: "error",
});

/** Contributed audio and video importers. */
export const subtitleMediaImporters = createExtensionPoint<SubtitleMediaImporter>({
  id: "subtitle-editor.media-importers",
  key: (importer) => importer.id,
  duplicates: "error",
});

const extensionOf = (name: string): string => name.split(".").at(-1)?.toLocaleLowerCase() ?? "";

/** Platform plugin owning subtitle documents, media, selection, and editing actions. */
export const subtitleEditorPlugin = createPlugin({
  id: "subtitle-editor.core",
  setup({ actions, extensions, owner }) {
    extensions.register(subtitleFormats);
    extensions.register(subtitleMediaImporters);
    extensions.contribute(subtitleFormats, srtFormat);
    const state = createStore<SubtitleEditorState>({
      document: createSubtitleDocument({
        id: "untitled",
        title: "Untitled",
        cues: [
          { id: "cue-1", startMs: 1_000, endMs: 3_000, text: "First subtitle" },
          { id: "cue-2", startMs: 3_500, endMs: 5_500, text: "Second subtitle" },
        ],
      }),
      selectedCueId: "cue-1",
      playheadMs: 0,
      playing: false,
    });
    owner.add(state);

    const importSubtitles = actions.register(
      createAction<SubtitleImportInput, SubtitleDocument>({
        id: "subtitle-editor.import-subtitles",
        title: "Import subtitle document",
        category: "Subtitle",
        handler: ({ input }) => {
          const formats = extensions.select(subtitleFormats).get();
          const format = input.formatId
            ? formats.find((candidate) => candidate.id === input.formatId)
            : formats.find((candidate) => candidate.extensions.includes(extensionOf(input.name)));
          if (!format) throw new TypeError(`No subtitle format accepts "${input.name}"`);
          const document = format.parse(input.content, {
            id: input.name,
            title: input.name,
          });
          state.set({
            ...state.get(),
            document,
            selectedCueId: document.cues[0]?.id,
            playheadMs: 0,
          });
          return document;
        },
      }),
    );
    const importMedia = actions.register(
      createAction<MediaImportInput>({
        id: "subtitle-editor.import-media",
        title: "Import audio or video",
        category: "Media",
        handler: async ({ input }) => {
          const importer = extensions
            .select(subtitleMediaImporters)
            .get()
            .find((candidate) =>
              candidate.accepts.some(
                (accepted) => input.type === accepted || input.type.startsWith(`${accepted}/`),
              ),
            );
          if (!importer) throw new TypeError(`No media importer accepts "${input.type}"`);
          const media = await importer.import(input);
          state.set({ ...state.get(), media });
        },
      }),
    );
    const selectCue = actions.register(
      createAction<{ readonly cueId?: string }>({
        id: "subtitle-editor.select-cue",
        title: "Select subtitle cue",
        handler: ({ input }) => {
          state.set({ ...state.get(), selectedCueId: input.cueId });
        },
      }),
    );
    const updateSelectedCue = actions.register(
      createAction<Partial<Omit<SubtitleCue, "id">>>({
        id: "subtitle-editor.update-selected-cue",
        title: "Update selected cue",
        handler: ({ input }) => {
          const current = state.get();
          if (!current.document || !current.selectedCueId) return;
          state.set({
            ...current,
            document: updateCue(current.document, current.selectedCueId, input),
          });
        },
      }),
    );
    const updateCueById = actions.register(
      createAction<{
        readonly cueId: string;
        readonly patch: Partial<Omit<SubtitleCue, "id">>;
      }>({
        id: "subtitle-editor.update-cue",
        title: "Update subtitle cue",
        handler: ({ input }) => {
          const current = state.get();
          if (!current.document) return;
          state.set({
            ...current,
            document: updateCue(current.document, input.cueId, input.patch),
          });
        },
      }),
    );
    const addCue = actions.register(
      createAction<void>({
        id: "subtitle-editor.add-cue",
        title: "Add subtitle cue",
        handler: () => {
          const current = state.get();
          if (!current.document) return;
          const next = insertCue(current.document, {
            startMs: current.playheadMs,
            endMs: current.playheadMs + 2_000,
            text: "New subtitle",
          });
          state.set({
            ...current,
            document: next,
            selectedCueId: next.cues.find(
              (cue) => cue.startMs === current.playheadMs && cue.text === "New subtitle",
            )?.id,
          });
        },
      }),
    );
    const deleteSelectedCue = actions.register(
      createAction<void>({
        id: "subtitle-editor.delete-selected-cue",
        title: "Delete selected cue",
        handler: () => {
          const current = state.get();
          if (!current.document || !current.selectedCueId) return;
          const document = removeCue(current.document, current.selectedCueId);
          state.set({
            ...current,
            document,
            selectedCueId: document.cues[0]?.id,
          });
        },
      }),
    );
    const setPlayhead = actions.register(
      createAction<{ readonly positionMs: number }>({
        id: "subtitle-editor.set-playhead",
        title: "Set playhead",
        handler: ({ input }) => {
          state.set({
            ...state.get(),
            playheadMs: Math.max(0, Math.round(input.positionMs)),
          });
        },
      }),
    );
    const togglePlayback = actions.register(
      createAction<void>({
        id: "subtitle-editor.toggle-playback",
        title: "Play or pause",
        category: "Playback",
        handler: () => {
          state.set({ ...state.get(), playing: !state.get().playing });
        },
      }),
    );

    return {
      expose: {
        state: state.readonly(),
        formats: subtitleFormats,
        mediaImporters: subtitleMediaImporters,
        actions: {
          importSubtitles,
          importMedia,
          selectCue,
          updateSelectedCue,
          updateCue: updateCueById,
          addCue,
          deleteSelectedCue,
          setPlayhead,
          togglePlayback,
        },
      },
    };
  },
});
