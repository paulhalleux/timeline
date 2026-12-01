import { createDerivedStore, createStore } from "@ptl/store";
import {
  createAction,
  createContextKey,
  createActionMenuItem,
  createPlugin,
  createShortcut,
  createToggleMenuItem,
  createToggleAction,
} from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import {
  PlayheadModule,
  RulerModule,
  SnapTargetsModule,
  Timeline,
  ViewportDragModule,
  WaveformModule,
} from "@ptl/timeline-core";
import { emptySubtitleExtensions, microseconds, subtitleCueId } from "@subtitle/core";
import { subtitleEditorScope, subtitleHasSelection, subtitlePlugin } from "@subtitle/platform";

import { subtitleTimeToMilliseconds } from "./subtitle-time";
import {
  timelineFrameRate,
  timelineGridSize,
  timelineGridSnapping,
  timelineFollowPlayhead,
  timelineMenu,
  timelinePlaybackGroup,
  timelineSettingsPage,
  timelineSnapThreshold,
  timelineSnapping,
  timelineSnappingGroup,
} from "./timeline-definitions";

const timelineSnappingEnabled = createContextKey({
  id: "timeline.snappingEnabled",
  defaultValue: true,
});

const timelineGridSnappingEnabled = createContextKey({
  id: "timeline.gridSnappingEnabled",
  defaultValue: true,
});

const timelineFollowPlayheadEnabled = createContextKey({
  id: "timeline.followPlayheadEnabled",
  defaultValue: false,
});

const timelineContentLoopEnabled = createContextKey({
  id: "timeline.contentLoopEnabled",
  defaultValue: false,
});

const timelineRegionLoopEnabled = createContextKey({
  id: "timeline.regionLoopEnabled",
  defaultValue: false,
});

/** Named point of interest displayed on the timeline. */
export interface EditorTimelineMarker {
  readonly id: string;
  readonly position: number;
  readonly label: string;
}

/** Timeline state owned by the timeline platform plugin. */
export interface EditorTimelineState {
  readonly snapPosition?: number;
  readonly seekRevision: number;
  readonly playbackRate: number;
  readonly loopMode: "none" | "content" | "region";
  readonly loopRegion?: {
    readonly start: number;
    readonly end: number;
  };
  readonly markers: readonly EditorTimelineMarker[];
}

/** Owns the editor timeline instance, state, Dock tool, and timeline actions. */
export const timelinePlugin = createPlugin({
  id: "editor.timeline",
  dependencies: [dockPlugin, subtitlePlugin] as const,
  setup({ actions, context, dependencies, extensions, keymap, menus, owner, settings }) {
    const dock = dependencies.get(dockPlugin);
    const subtitle = dependencies.get(subtitlePlugin);
    const timeline = owner.add(
      new Timeline({
        minVisibleRange: 100,
        maxVisibleRange: 1_000 * 60 * 2,
        visibleRange: 10_000,
        headerOffsetPx: 112,
        modules: [
          new RulerModule(),
          new WaveformModule(),
          new PlayheadModule(),
          new SnapTargetsModule(),
          new ViewportDragModule(),
        ],
      }),
    );
    const state = owner.add(
      createStore<EditorTimelineState>({
        snapPosition: undefined,
        seekRevision: 0,
        playbackRate: 1,
        loopMode: "none",
        loopRegion: undefined,
        markers: [],
      }),
    );
    let markerSequence = 0;
    let cueSequence = 0;

    settings.registerPage(timelineSettingsPage);
    settings.registerGroup(timelinePlaybackGroup);
    settings.registerGroup(timelineSnappingGroup);
    settings.register(timelineFollowPlayhead);
    settings.register(timelineFrameRate);
    settings.register(timelineSnapping);
    settings.register(timelineGridSnapping);
    settings.register(timelineSnapThreshold);
    settings.register(timelineGridSize);
    extensions.register(timelineMenu.items);
    menus.register(timelineMenu);

    context.bind({
      key: timelineFollowPlayheadEnabled,
      store: settings.select(timelineFollowPlayhead),
      select: (value) => value,
    });
    context.bind({
      key: timelineSnappingEnabled,
      store: settings.select(timelineSnapping),
      select: (value) => value,
    });
    context.bind({
      key: timelineGridSnappingEnabled,
      store: settings.select(timelineGridSnapping),
      select: (value) => value,
    });
    context.bind({
      key: timelineContentLoopEnabled,
      store: owner.add(createDerivedStore(state, (value) => value.loopMode === "content")),
      select: (value) => value,
    });
    context.bind({
      key: timelineRegionLoopEnabled,
      store: owner.add(createDerivedStore(state, (value) => value.loopMode === "region")),
      select: (value) => value,
    });

    const fit = actions.register(
      createAction({
        id: "timeline.fit",
        title: "Fit timeline",
        category: "Timeline",
        handler: () => {
          const document = subtitle.editor.documentState.get().document;
          const cueEnd = Math.max(
            0,
            ...(document?.tracks.flatMap((track) =>
              track.cues.map((cue) => subtitleTimeToMilliseconds(cue.timing.end)),
            ) ?? []),
          );
          timeline.fitRange(0, Math.max(subtitle.media.get()?.durationMs ?? 0, cueEnd, 1_000));
        },
      }),
    );
    const seek = (position: number): void => {
      const nextPosition = Math.max(0, position);
      PlayheadModule.for(timeline).setPosition(nextPosition);
      subtitle.editor.setPlayhead(microseconds(nextPosition * 1_000));
      state.update((value) => {
        value.seekRevision += 1;
      });
    };
    const getEditPoints = (): readonly number[] => {
      const document = subtitle.editor.documentState.get().document;
      const cuePoints =
        document?.tracks.flatMap((track) =>
          track.cues.flatMap((cue) => [
            subtitleTimeToMilliseconds(cue.timing.start),
            subtitleTimeToMilliseconds(cue.timing.end),
          ]),
        ) ?? [];
      return [
        ...new Set([0, ...cuePoints, ...state.get().markers.map((marker) => marker.position)]),
      ]
        .filter(Number.isFinite)
        .sort((left, right) => left - right);
    };
    const jumpToPreviousEdit = actions.register(
      createAction({
        id: "timeline.jumpToPreviousEdit",
        title: "Previous edit point",
        category: "Playback",
        handler: () => {
          const position = subtitleTimeToMilliseconds(subtitle.editor.uiState.get().playhead);
          seek(getEditPoints().findLast((candidate) => candidate < position - 1) ?? 0);
        },
      }),
    );
    const jumpToNextEdit = actions.register(
      createAction({
        id: "timeline.jumpToNextEdit",
        title: "Next edit point",
        category: "Playback",
        handler: () => {
          const position = subtitleTimeToMilliseconds(subtitle.editor.uiState.get().playhead);
          const target = getEditPoints().find((candidate) => candidate > position + 1);
          if (target !== undefined) seek(target);
        },
      }),
    );
    const stepFrame = (direction: -1 | 1): void => {
      subtitle.editor.setPlaying(false);
      const position = subtitleTimeToMilliseconds(subtitle.editor.uiState.get().playhead);
      const frameRate = subtitle.media.get()?.frameRate ?? settings.get(timelineFrameRate);
      seek(position + direction * (1_000 / frameRate));
    };
    const stepFrameBackward = actions.register(
      createAction({
        id: "timeline.stepFrameBackward",
        title: "Step one frame backward",
        category: "Playback",
        handler: () => stepFrame(-1),
      }),
    );
    const stepFrameForward = actions.register(
      createAction({
        id: "timeline.stepFrameForward",
        title: "Step one frame forward",
        category: "Playback",
        handler: () => stepFrame(1),
      }),
    );
    const setPlaybackRate = actions.register(
      createAction<{ readonly rate: number }>({
        id: "timeline.setPlaybackRate",
        title: "Set playback speed",
        category: "Playback",
        handler: ({ input }) => {
          if (!Number.isFinite(input.rate) || input.rate < 0.25 || input.rate > 4) {
            throw new TypeError("Playback speed must be between 0.25x and 4x");
          }
          state.update((value) => {
            value.playbackRate = input.rate;
          });
        },
      }),
    );
    const trimFocusedCue = (edge: "start" | "end"): void => {
      const uiState = subtitle.editor.uiState.get();
      const cueId = uiState.focusedCueId;
      if (!cueId) return;
      const cue = subtitle.editor.documentState
        .get()
        .document?.tracks.flatMap((track) => track.cues)
        .find((candidate) => candidate.id === cueId);
      if (!cue) return;
      const playhead = uiState.playhead;
      const minimumDuration = microseconds(100_000);
      const timing =
        edge === "start"
          ? {
              start: microseconds(
                Math.max(0, Math.min(playhead, cue.timing.end - minimumDuration)),
              ),
              end: cue.timing.end,
            }
          : {
              start: cue.timing.start,
              end: microseconds(Math.max(cue.timing.start + minimumDuration, playhead)),
            };
      subtitle.editor.execute({
        type: "update-cue-timing",
        cueId,
        timing,
      });
    };
    const trimCueStartToPlayhead = actions.register(
      createAction({
        id: "timeline.trimCueStartToPlayhead",
        title: "Trim cue start to playhead",
        category: "Subtitle",
        enabled: subtitleHasSelection,
        handler: () => trimFocusedCue("start"),
      }),
    );
    const trimCueEndToPlayhead = actions.register(
      createAction({
        id: "timeline.trimCueEndToPlayhead",
        title: "Trim cue end to playhead",
        category: "Subtitle",
        enabled: subtitleHasSelection,
        handler: () => trimFocusedCue("end"),
      }),
    );
    const toggleSnapping = actions.register(
      createToggleAction({
        id: "timeline.toggleSnapping",
        title: "Toggle timeline snapping",
        category: "Timeline",
        checked: timelineSnappingEnabled,
        handler: () => settings.set(timelineSnapping, !settings.get(timelineSnapping)),
      }),
    );
    const toggleFollowPlayhead = actions.register(
      createToggleAction({
        id: "timeline.toggleFollowPlayhead",
        title: "Keep playhead centered",
        category: "Timeline",
        checked: timelineFollowPlayheadEnabled,
        handler: () => settings.set(timelineFollowPlayhead, !settings.get(timelineFollowPlayhead)),
      }),
    );
    const toggleGridSnapping = actions.register(
      createToggleAction({
        id: "timeline.toggleGridSnapping",
        title: "Toggle grid snapping",
        category: "Timeline",
        checked: timelineGridSnappingEnabled,
        handler: () => settings.set(timelineGridSnapping, !settings.get(timelineGridSnapping)),
      }),
    );
    const toggleContentLoop = actions.register(
      createToggleAction({
        id: "timeline.toggleContentLoop",
        title: "Loop full content",
        category: "Timeline",
        checked: timelineContentLoopEnabled,
        handler: () =>
          state.update((value) => {
            value.loopMode = value.loopMode === "content" ? "none" : "content";
          }),
      }),
    );
    const toggleRegionLoop = actions.register(
      createToggleAction({
        id: "timeline.toggleRegionLoop",
        title: "Loop selected region",
        category: "Timeline",
        checked: timelineRegionLoopEnabled,
        handler: () =>
          state.update((value) => {
            value.loopMode = value.loopMode === "region" || !value.loopRegion ? "none" : "region";
          }),
      }),
    );
    const setLoopRegion = actions.register(
      createAction<{ readonly start: number; readonly end: number }>({
        id: "timeline.setLoopRegion",
        title: "Set timeline loop region",
        category: "Timeline",
        handler: ({ input }) =>
          state.update((value) => {
            value.loopRegion = {
              start: Math.max(0, Math.min(input.start, input.end)),
              end: Math.max(input.start, input.end),
            };
            value.loopMode = "region";
          }),
      }),
    );
    const clearLoopRegion = actions.register(
      createAction({
        id: "timeline.clearLoopRegion",
        title: "Remove loop region",
        category: "Timeline",
        handler: () =>
          state.update((value) => {
            value.loopRegion = undefined;
            if (value.loopMode === "region") value.loopMode = "none";
          }),
      }),
    );
    const addMarker = actions.register(
      createAction<{ readonly position?: number; readonly label?: string } | void>({
        id: "timeline.addMarker",
        title: "Add marker",
        category: "Timeline",
        handler: ({ input }) =>
          state.update((value) => {
            const position =
              input?.position ?? subtitleTimeToMilliseconds(subtitle.editor.uiState.get().playhead);
            const number = ++markerSequence;
            value.markers = [
              ...value.markers,
              {
                id: `marker-${number}`,
                position: Math.max(0, position),
                label: input?.label?.trim() || `Marker ${number}`,
              },
            ];
          }),
      }),
    );
    const clearMarkers = actions.register(
      createAction({
        id: "timeline.clearMarkers",
        title: "Clear markers",
        category: "Timeline",
        handler: () =>
          state.update((value) => {
            value.markers = [];
          }),
      }),
    );
    const removeMarker = actions.register(
      createAction<{ readonly markerId: string }>({
        id: "timeline.removeMarker",
        title: "Remove marker",
        category: "Timeline",
        handler: ({ input }) =>
          state.update((value) => {
            value.markers = value.markers.filter((marker) => marker.id !== input.markerId);
          }),
      }),
    );
    const createCue = actions.register(
      createAction<{ readonly start: number; readonly end: number }>({
        id: "timeline.createCue",
        title: "Create cue from timeline range",
        category: "Timeline",
        handler: ({ input }) => {
          const document = subtitle.editor.documentState.get().document;
          if (!document) throw new TypeError("No subtitle document is open");
          const trackId = subtitle.editor.uiState.get().activeTrackId ?? document.tracks[0]?.id;
          if (!trackId) throw new TypeError("No subtitle track is available");
          const start = Math.max(0, Math.min(input.start, input.end));
          const end = Math.max(start + 100, Math.max(input.start, input.end));
          const id = subtitleCueId(`timeline-cue-${Date.now()}-${++cueSequence}`);
          const defaultStyle =
            document.styles.find((style) => style.name?.toLowerCase() === "default") ??
            document.styles[0];
          subtitle.editor.execute({
            type: "add-cue",
            trackId,
            cue: {
              id,
              timing: {
                start: microseconds(start * 1_000),
                end: microseconds(end * 1_000),
              },
              payload: {
                type: "rich-text",
                content: [{ type: "text", value: "" }],
              },
              settings: {},
              styleIds: defaultStyle ? [defaultStyle.id] : [],
              metadata: {},
              extensions: emptySubtitleExtensions(),
            },
          });
          subtitle.editor.setSelection([id], id);
        },
      }),
    );

    menus.contribute(
      createActionMenuItem({
        id: "timeline.fit.item",
        menu: timelineMenu,
        action: fit,
        group: "view",
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.trimStart.item",
        menu: timelineMenu,
        action: trimCueStartToPlayhead,
        group: "playback",
        order: 5,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.trimEnd.item",
        menu: timelineMenu,
        action: trimCueEndToPlayhead,
        group: "playback",
        order: 6,
      }),
    );
    menus.contribute(
      createToggleMenuItem({
        id: "timeline.followPlayhead.item",
        menu: timelineMenu,
        action: toggleFollowPlayhead,
        group: "playback",
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.previousEdit.item",
        menu: timelineMenu,
        action: jumpToPreviousEdit,
        group: "playback",
        order: 1,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.nextEdit.item",
        menu: timelineMenu,
        action: jumpToNextEdit,
        group: "playback",
        order: 2,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.stepBackward.item",
        menu: timelineMenu,
        action: stepFrameBackward,
        group: "playback",
        order: 3,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.stepForward.item",
        menu: timelineMenu,
        action: stepFrameForward,
        group: "playback",
        order: 4,
      }),
    );
    menus.contribute(
      createToggleMenuItem({
        id: "timeline.loopContent.item",
        menu: timelineMenu,
        action: toggleContentLoop,
        group: "playback",
        order: 20,
      }),
    );
    menus.contribute(
      createToggleMenuItem({
        id: "timeline.loopRegion.item",
        menu: timelineMenu,
        action: toggleRegionLoop,
        group: "playback",
        order: 30,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.clearLoopRegion.item",
        menu: timelineMenu,
        action: clearLoopRegion,
        group: "playback",
        order: 40,
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.addMarker.item",
        menu: timelineMenu,
        action: addMarker,
        group: "markers",
      }),
    );
    menus.contribute(
      createActionMenuItem({
        id: "timeline.clearMarkers.item",
        menu: timelineMenu,
        action: clearMarkers,
        group: "markers",
      }),
    );
    menus.contribute(
      createToggleMenuItem({
        id: "timeline.snapping.item",
        menu: timelineMenu,
        action: toggleSnapping,
        group: "snapping",
      }),
    );
    menus.contribute(
      createToggleMenuItem({
        id: "timeline.gridSnapping.item",
        menu: timelineMenu,
        action: toggleGridSnapping,
        group: "snapping",
      }),
    );
    const setSnapPosition = actions.register(
      createAction<{ readonly position?: number }>({
        id: "timeline.setSnapPosition",
        title: "Set timeline snap guide",
        handler: ({ input }) =>
          state.update((value) => {
            value.snapPosition = input.position;
          }),
      }),
    );

    keymap.register(
      createShortcut({
        id: "timeline.addMarker.shortcut",
        action: addMarker,
        hotkey: "M",
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.toggleRegionLoop.shortcut",
        action: toggleRegionLoop,
        hotkey: "Shift+L",
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.toggleContentLoop.shortcut",
        action: toggleContentLoop,
        hotkey: "Mod+Shift+L",
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.previousEdit.shortcut",
        action: jumpToPreviousEdit,
        hotkey: "ArrowUp",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.nextEdit.shortcut",
        action: jumpToNextEdit,
        hotkey: "ArrowDown",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.stepFrameBackward.shortcut",
        action: stepFrameBackward,
        hotkey: "ArrowLeft",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.stepFrameForward.shortcut",
        action: stepFrameForward,
        hotkey: "ArrowRight",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.trimCueStart.shortcut",
        action: trimCueStartToPlayhead,
        hotkey: "Shift+BracketLeft",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );
    keymap.register(
      createShortcut({
        id: "timeline.trimCueEnd.shortcut",
        action: trimCueEndToPlayhead,
        hotkey: "Shift+BracketRight",
        scope: subtitleEditorScope,
        preventDefault: true,
      }),
    );

    const timelineTool = createTool({
      id: "editor.timeline",
      title: "Timeline",
      defaultPlacement: "bottom-left",
      defaultPanelVisible: true,
      allowedPlacements: ["left-bottom", "right-bottom", "bottom-left", "bottom-right"],
      headerActions: [
        subtitle.actions.togglePlayback,
        subtitle.actions.addCue,
        fit,
        toggleFollowPlayhead,
        toggleContentLoop,
        toggleRegionLoop,
        addMarker,
        toggleSnapping,
        toggleGridSnapping,
      ],
      constraints: {
        minHeight: 170,
        preferredHeight: 250,
        maxHeight: 480,
      },
    });

    extensions.contribute(dock.tools, timelineTool);

    return {
      expose: {
        timeline,
        state: state.readonly(),
        /** Signals that an interactive timeline seek should update media immediately. */
        notifySeek: () =>
          state.update((value) => {
            value.seekRevision += 1;
          }),
        tool: timelineTool,
        actions: {
          fit,
          jumpToPreviousEdit,
          jumpToNextEdit,
          stepFrameBackward,
          stepFrameForward,
          setPlaybackRate,
          trimCueStartToPlayhead,
          trimCueEndToPlayhead,
          toggleFollowPlayhead,
          toggleContentLoop,
          toggleRegionLoop,
          setLoopRegion,
          clearLoopRegion,
          addMarker,
          clearMarkers,
          removeMarker,
          createCue,
          toggleSnapping,
          toggleGridSnapping,
          setSnapPosition,
        },
        menu: timelineMenu,
        settings: {
          followPlayhead: timelineFollowPlayhead,
          frameRate: timelineFrameRate,
          snapping: timelineSnapping,
          gridSnapping: timelineGridSnapping,
          snapThreshold: timelineSnapThreshold,
          gridSize: timelineGridSize,
        },
        subtitleActions: {
          togglePlayback: subtitle.actions.togglePlayback,
          addCue: subtitle.actions.addCue,
        },
      },
    };
  },
});
