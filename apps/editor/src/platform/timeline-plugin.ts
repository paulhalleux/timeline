import { createStore } from "@ptl/store";
import {
  createAction,
  createContextKey,
  createPlugin,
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
import { subtitlePlugin } from "@subtitle/platform";

import { subtitleTimeToMilliseconds } from "./subtitle-time";

const timelineSnappingEnabled = createContextKey({
  id: "timeline.snappingEnabled",
  defaultValue: true,
});

const timelineGridSnappingEnabled = createContextKey({
  id: "timeline.gridSnappingEnabled",
  defaultValue: true,
});

/** Timeline state owned by the timeline platform plugin. */
export interface EditorTimelineState {
  readonly snappingEnabled: boolean;
  readonly gridSnappingEnabled: boolean;
  readonly gridSizeMs: number;
  readonly snapPosition?: number;
}

/** Owns the editor timeline instance, state, Dock tool, and timeline actions. */
export const timelinePlugin = createPlugin({
  id: "editor.timeline",
  dependencies: [dockPlugin, subtitlePlugin] as const,
  setup({ actions, context, dependencies, extensions, owner }) {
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
        snappingEnabled: true,
        gridSnappingEnabled: true,
        gridSizeMs: 100,
        snapPosition: undefined,
      }),
    );

    context.bind({
      key: timelineSnappingEnabled,
      store: state,
      select: (value) => value.snappingEnabled,
    });
    context.bind({
      key: timelineGridSnappingEnabled,
      store: state,
      select: (value) => value.gridSnappingEnabled,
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
    const toggleSnapping = actions.register(
      createToggleAction({
        id: "timeline.toggleSnapping",
        title: "Toggle timeline snapping",
        category: "Timeline",
        checked: timelineSnappingEnabled,
        handler: () =>
          state.update((value) => {
            value.snappingEnabled = !value.snappingEnabled;
          }),
      }),
    );
    const toggleGridSnapping = actions.register(
      createToggleAction({
        id: "timeline.toggleGridSnapping",
        title: "Toggle grid snapping",
        category: "Timeline",
        checked: timelineGridSnappingEnabled,
        handler: () =>
          state.update((value) => {
            value.gridSnappingEnabled = !value.gridSnappingEnabled;
          }),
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
        tool: timelineTool,
        actions: { fit, toggleSnapping, toggleGridSnapping, setSnapPosition },
        subtitleActions: {
          togglePlayback: subtitle.actions.togglePlayback,
          addCue: subtitle.actions.addCue,
        },
      },
    };
  },
});
