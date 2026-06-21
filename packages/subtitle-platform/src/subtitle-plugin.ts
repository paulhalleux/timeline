import { createStore } from "@ptl/store";
import {
  and,
  createAction,
  createActionMenuItem,
  createExtensionPoint,
  createPlugin,
  createShortcut,
  createSubmenuMenuItem,
} from "@ptl/platform-core";
import { dockPlugin } from "@ptl/dock-core";
import {
  emptySubtitleExtensions,
  findSubtitleText,
  microseconds,
  subtitleCueId,
  type CueContentNode,
  type CueTiming,
  type SubtitleCue,
  type SubtitleCueId,
  type SubtitleDocumentMetadata,
  type SubtitleTime,
  type SubtitleTextSearchOptions,
  type SubtitleTrack,
  type SubtitleTrackId,
} from "@subtitle/core";
import {
  createSubtitleEditor,
  type ExportSubtitleInput,
  type OpenSubtitleInput,
} from "@subtitle/editor-core";
import type { SubtitleExportResult, SubtitleImportResult } from "@subtitle/format-api";

import type { MediaImportInput, SubtitleMedia, SubtitleMediaImporter } from "./media-types";
import {
  defaultSubtitleFormat,
  inspectEmptyCues,
  inspectOverlappingCues,
  inspectionMaximumLines,
  inspectionMaximumReadingSpeed,
  inspectionMinimumDuration,
  snapTimingToFrames,
  subtitleActiveFormatId,
  subtitleCanRedo,
  subtitleCanUndo,
  subtitleDirty,
  subtitleEditorScope,
  subtitleExportMenu,
  subtitleFileMenu,
  subtitleFormats,
  subtitleGeneralSettings,
  subtitleInspectionSettings,
  subtitleHasDocument,
  subtitleHasSelection,
  subtitleSettingsPage,
} from "./subtitle-definitions";

/** Host-specific media importers available to subtitle workspaces. */
export const subtitleMediaImporters = createExtensionPoint<SubtitleMediaImporter>({
  id: "subtitle.mediaImporters",
  key: (importer) => importer.id,
  duplicates: "error",
});

/** Main platform bridge around one independent subtitle editor service. */
export const subtitlePlugin = createPlugin({
  id: "subtitle",
  dependencies: [dockPlugin] as const,
  setup({ actions, context, dependencies, extensions, keymap, menus, owner, settings }) {
    const dock = dependencies.get(dockPlugin);
    extensions.register(subtitleFormats);
    extensions.register(subtitleMediaImporters);
    extensions.register(subtitleFileMenu.items);
    extensions.register(subtitleExportMenu.items);
    menus.register(subtitleFileMenu);
    menus.register(subtitleExportMenu);
    menus.contribute(
      createSubmenuMenuItem({
        id: "subtitle.export.submenu",
        menu: subtitleFileMenu,
        submenu: subtitleExportMenu,
        group: "document",
        order: 20,
      }),
    );
    settings.registerPage(subtitleSettingsPage);
    settings.registerGroup(subtitleGeneralSettings);
    settings.registerGroup(subtitleInspectionSettings);
    settings.register(defaultSubtitleFormat);
    settings.register(snapTimingToFrames);
    settings.register(inspectOverlappingCues);
    settings.register(inspectEmptyCues);
    settings.register(inspectionMinimumDuration);
    settings.register(inspectionMaximumReadingSpeed);
    settings.register(inspectionMaximumLines);

    let cueSequence = 0;
    const editor = createSubtitleEditor({
      formats: extensions.select(subtitleFormats),
      ids: {
        cueId: () => subtitleCueId(`cue-${++cueSequence}`),
      },
    });
    owner.add(editor);
    const refreshInspection = (): void =>
      editor.setInspectionOptions({
        detectOverlaps: settings.get(inspectOverlappingCues),
        detectEmptyCues: settings.get(inspectEmptyCues),
        minimumDurationMs: settings.get(inspectionMinimumDuration),
        maximumCharactersPerSecond: settings.get(inspectionMaximumReadingSpeed),
        maximumLines: settings.get(inspectionMaximumLines),
      });
    refreshInspection();
    owner.add(settings.select(inspectOverlappingCues).subscribeNotify(refreshInspection));
    owner.add(settings.select(inspectEmptyCues).subscribeNotify(refreshInspection));
    owner.add(settings.select(inspectionMinimumDuration).subscribeNotify(refreshInspection));
    owner.add(settings.select(inspectionMaximumReadingSpeed).subscribeNotify(refreshInspection));
    owner.add(settings.select(inspectionMaximumLines).subscribeNotify(refreshInspection));
    const media = owner.add(createStore<SubtitleMedia | undefined>(undefined));
    const releaseMedia = (value: SubtitleMedia | undefined): void => {
      if (value?.url?.startsWith("blob:")) URL.revokeObjectURL(value.url);
    };
    owner.add(() => releaseMedia(media.get()));

    context.bind({
      key: subtitleHasDocument,
      store: editor.documentState,
      select: (state) => state.document !== undefined,
    });
    context.bind({
      key: subtitleDirty,
      store: editor.documentState,
      select: (state) => state.dirty,
    });
    context.bind({
      key: subtitleActiveFormatId,
      store: editor.documentState,
      select: (state) => state.source?.formatId,
    });
    context.bind({
      key: subtitleHasSelection,
      store: editor.uiState,
      select: (state) => state.selectedCueIds.length > 0,
    });
    context.bind({
      key: subtitleCanUndo,
      store: editor.historyState,
      select: (state) => state.canUndo,
    });
    context.bind({
      key: subtitleCanRedo,
      store: editor.historyState,
      select: (state) => state.canRedo,
    });

    const openSubtitle = actions.register(
      createAction<OpenSubtitleInput, SubtitleImportResult<unknown>>({
        id: "subtitle.open",
        title: "Open subtitle document",
        category: "Subtitle",
        handler: ({ input }) => editor.open(input),
      }),
    );
    const newSubtitle = actions.register(
      createAction<void, SubtitleImportResult<unknown>>({
        id: "subtitle.new",
        title: "New subtitle document",
        category: "Subtitle",
        handler: () =>
          editor.open({
            fileName: "untitled.srt",
            formatId: "srt",
            bytes: new Uint8Array(),
          }),
      }),
    );
    const closeSubtitle = actions.register(
      createAction({
        id: "subtitle.close",
        title: "Close subtitle document",
        category: "Subtitle",
        enabled: subtitleHasDocument,
        handler: () => editor.close(),
      }),
    );
    const exportSubtitle = actions.register(
      createAction<ExportSubtitleInput, SubtitleExportResult>({
        id: "subtitle.export",
        title: "Export subtitles",
        category: "Subtitle",
        enabled: subtitleHasDocument,
        handler: ({ input }) => editor.export(input),
      }),
    );
    const addCue = actions.register(
      createAction<void>({
        id: "subtitle.addCue",
        title: "Add cue",
        enabled: subtitleHasDocument,
        handler: () => {
          const document = editor.documentState.get().document!;
          const trackId = editor.uiState.get().activeTrackId ?? document.tracks[0]?.id;
          if (!trackId) throw new TypeError("No subtitle track is available");
          const start = editor.uiState.get().playhead;
          const id = subtitleCueId(`cue-${++cueSequence}`);
          editor.execute({
            type: "add-cue",
            trackId,
            cue: {
              id,
              timing: {
                start,
                end: microseconds(start + 2_000_000),
              },
              payload: {
                type: "rich-text",
                content: [{ type: "text", value: "" }],
              },
              settings: {},
              styleIds: [],
              metadata: {},
              extensions: emptySubtitleExtensions(),
            },
          });
          editor.setSelection([id], id);
        },
      }),
    );
    const deleteCues = actions.register(
      createAction<void>({
        id: "subtitle.deleteCues",
        title: "Delete cues",
        enabled: and(subtitleHasDocument, subtitleHasSelection),
        handler: () => {
          const cueIds = editor.uiState.get().selectedCueIds;
          if (cueIds.length === 0) return;
          editor.execute({ type: "delete-cues", cueIds });
          editor.setSelection([]);
        },
      }),
    );
    const updateCueTiming = actions.register(
      createAction<{
        readonly cueId: SubtitleCueId;
        readonly timing: CueTiming;
        readonly groupId?: string;
      }>({
        id: "subtitle.updateCueTiming",
        title: "Update cue timing",
        enabled: subtitleHasDocument,
        handler: ({ input }) =>
          editor.execute(
            {
              type: "update-cue-timing",
              cueId: input.cueId,
              timing: input.timing,
            },
            input.groupId,
          ),
      }),
    );
    const updateCueContent = actions.register(
      createAction<{
        readonly cueId: SubtitleCueId;
        readonly content: readonly CueContentNode[];
      }>({
        id: "subtitle.updateCueContent",
        title: "Update cue content",
        enabled: subtitleHasDocument,
        handler: ({ input }) =>
          editor.execute({
            type: "update-cue-content",
            cueId: input.cueId,
            content: input.content,
          }),
      }),
    );
    const updateCueProperties = actions.register(
      createAction<{
        readonly cueId: SubtitleCueId;
        readonly properties: Pick<SubtitleCue, "settings" | "styleIds" | "metadata" | "extensions">;
        readonly groupId?: string;
      }>({
        id: "subtitle.updateCueProperties",
        title: "Update cue properties",
        enabled: subtitleHasDocument,
        handler: ({ input }) =>
          editor.execute(
            {
              type: "update-cue-properties",
              cueId: input.cueId,
              properties: input.properties,
            },
            input.groupId,
          ),
      }),
    );
    const updateDocumentMetadata = actions.register(
      createAction<{ readonly metadata: SubtitleDocumentMetadata; readonly groupId?: string }>({
        id: "subtitle.updateDocumentMetadata",
        title: "Update document metadata",
        enabled: subtitleHasDocument,
        handler: ({ input }) =>
          editor.execute(
            {
              type: "update-document-metadata",
              metadata: input.metadata,
            },
            input.groupId,
          ),
      }),
    );
    const updateTrackProperties = actions.register(
      createAction<{
        readonly trackId: SubtitleTrackId;
        readonly properties: Pick<SubtitleTrack, "kind" | "label" | "language">;
        readonly groupId?: string;
      }>({
        id: "subtitle.updateTrackProperties",
        title: "Update subtitle track",
        enabled: subtitleHasDocument,
        handler: ({ input }) =>
          editor.execute(
            {
              type: "update-track-properties",
              trackId: input.trackId,
              properties: input.properties,
            },
            input.groupId,
          ),
      }),
    );
    const replaceText = actions.register(
      createAction<
        SubtitleTextSearchOptions & {
          readonly replacement: string;
          readonly cueIds?: readonly SubtitleCueId[];
        },
        number
      >({
        id: "subtitle.replaceText",
        title: "Replace subtitle text",
        enabled: subtitleHasDocument,
        handler: ({ input }) => {
          const document = editor.documentState.get().document;
          if (!document) return 0;
          const matches = findSubtitleText(document, input).filter(
            (match) => !input.cueIds || input.cueIds.includes(match.cueId),
          );
          if (matches.length === 0) return 0;
          editor.execute({ type: "replace-text", options: input });
          return matches.reduce((count, match) => count + match.matchCount, 0);
        },
      }),
    );
    const splitCue = actions.register(
      createAction<void>({
        id: "subtitle.splitCue",
        title: "Split cue at playhead",
        enabled: and(subtitleHasDocument, subtitleHasSelection),
        handler: () => {
          const cueId = editor.uiState.get().focusedCueId;
          if (!cueId) return;
          const cue = editor.documentState
            .get()
            .document?.tracks.flatMap((track) => track.cues)
            .find((candidate) => candidate.id === cueId);
          if (!cue) return;
          const playhead = editor.uiState.get().playhead;
          const at =
            playhead > cue.timing.start && playhead < cue.timing.end
              ? playhead
              : microseconds((cue.timing.start + cue.timing.end) / 2);
          editor.execute({
            type: "split-cue",
            cueId,
            at,
          });
        },
      }),
    );
    const mergeCues = actions.register(
      createAction<void>({
        id: "subtitle.mergeCues",
        title: "Merge selected cues",
        enabled: and(subtitleHasDocument, subtitleHasSelection),
        handler: () => {
          const cueIds = editor.uiState.get().selectedCueIds;
          if (cueIds.length < 2) {
            throw new TypeError("Select at least two cues to merge");
          }
          editor.execute({ type: "merge-cues", cueIds });
          editor.setSelection([cueIds[0]!], cueIds[0]);
        },
      }),
    );
    const selectCue = actions.register(
      createAction<{ readonly cueId?: SubtitleCueId }>({
        id: "subtitle.selectCue",
        title: "Select cue",
        handler: ({ input }) => editor.setSelection(input.cueId ? [input.cueId] : [], input.cueId),
      }),
    );
    const setPlayhead = actions.register(
      createAction<{ readonly position: SubtitleTime }>({
        id: "subtitle.setPlayhead",
        title: "Set playhead",
        handler: ({ input }) => editor.setPlayhead(input.position),
      }),
    );
    const togglePlayback = actions.register(
      createAction({
        id: "subtitle.togglePlayback",
        title: "Play or pause",
        category: "Playback",
        handler: () => editor.setPlaying(!editor.uiState.get().playing),
      }),
    );
    const undo = actions.register(
      createAction({
        id: "subtitle.undo",
        title: "Undo subtitle edit",
        enabled: subtitleCanUndo,
        handler: () => editor.undo(),
      }),
    );
    const redo = actions.register(
      createAction({
        id: "subtitle.redo",
        title: "Redo subtitle edit",
        enabled: subtitleCanRedo,
        handler: () => editor.redo(),
      }),
    );
    const importMediaInput = async (input: MediaImportInput): Promise<void> => {
      const importer = extensions
        .select(subtitleMediaImporters)
        .get()
        .find((candidate) =>
          candidate.accepts.some(
            (accepted) => input.type === accepted || input.type.startsWith(`${accepted}/`),
          ),
        );
      if (!importer) {
        throw new TypeError(`No media importer accepts "${input.type}"`);
      }
      const imported = await importer.import(input);
      releaseMedia(media.get());
      media.set(imported);
    };
    const importMedia = actions.register(
      createAction<MediaImportInput>({
        id: "subtitle.importMedia",
        title: "Import audio or video",
        handler: ({ input }) => importMediaInput(input),
      }),
    );

    menus.contribute(
      createActionMenuItem({
        id: "subtitle.close.item",
        menu: subtitleFileMenu,
        action: closeSubtitle,
        group: "document",
        order: 10,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "subtitle.new.item",
        menu: subtitleFileMenu,
        action: newSubtitle,
        group: "document",
        order: 5,
      }),
    );
    extensions.derive({
      id: "subtitle.export-format-items",
      source: subtitleFormats,
      target: subtitleExportMenu.items,
      key: (item) => item.id,
      derive: (formats) =>
        formats.map((format) =>
          createActionMenuItem({
            id: `subtitle.export.${format.id}`,
            menu: subtitleExportMenu,
            title: `${format.name} (.${format.extensions[0] ?? format.id})`,
            action: exportSubtitle,
            input: { format, acknowledgeLosses: false },
          }),
        ),
    });

    const shortcuts = {
      togglePlayback: createShortcut({
        id: "subtitle.togglePlayback.shortcut",
        action: togglePlayback,
        hotkey: "Space",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
      addCue: createShortcut({
        id: "subtitle.addCue.shortcut",
        action: addCue,
        hotkey: "Mod+Enter",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
      deleteCues: createShortcut({
        id: "subtitle.deleteCues.shortcut",
        action: deleteCues,
        hotkey: "Backspace",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
      undo: createShortcut({
        id: "subtitle.undo.shortcut",
        action: undo,
        hotkey: "Mod+Z",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
      redo: createShortcut({
        id: "subtitle.redo.shortcut",
        action: redo,
        hotkey: "Mod+Shift+Z",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
      splitCue: createShortcut({
        id: "subtitle.splitCue.shortcut",
        action: splitCue,
        hotkey: "Mod+K",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    };
    keymap.register(shortcuts.togglePlayback);
    keymap.register(shortcuts.addCue);
    keymap.register(shortcuts.deleteCues);
    keymap.register(shortcuts.undo);
    keymap.register(shortcuts.redo);
    keymap.register(shortcuts.splitCue);

    return {
      expose: {
        editor,
        dock,
        formats: subtitleFormats,
        media: media.readonly(),
        importMedia: importMediaInput,
        mediaImporters: subtitleMediaImporters,
        actions: {
          openSubtitle,
          newSubtitle,
          closeSubtitle,
          exportSubtitle,
          addCue,
          deleteCues,
          updateCueTiming,
          updateCueContent,
          updateCueProperties,
          updateDocumentMetadata,
          updateTrackProperties,
          replaceText,
          splitCue,
          mergeCues,
          selectCue,
          setPlayhead,
          togglePlayback,
          undo,
          redo,
          importMedia,
        },
        shortcuts,
      },
    };
  },
});
