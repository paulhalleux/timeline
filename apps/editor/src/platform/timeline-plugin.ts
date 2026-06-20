import { createStore } from "@ptl/store";
import {
  createAction,
  createContextKey,
  createActionMenuItem,
  createPlugin,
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
import { subtitlePlugin } from "@subtitle/platform";

import { subtitleTimeToMilliseconds } from "./subtitle-time";
import {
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

/** Timeline state owned by the timeline platform plugin. */
export interface EditorTimelineState {
  readonly snapPosition?: number;
}

/** Owns the editor timeline instance, state, Dock tool, and timeline actions. */
export const timelinePlugin = createPlugin({
  id: "editor.timeline",
  dependencies: [dockPlugin, subtitlePlugin] as const,
  setup({ actions, context, dependencies, extensions, menus, owner, settings }) {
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
      }),
    );

    settings.registerPage(timelineSettingsPage);
    settings.registerGroup(timelinePlaybackGroup);
    settings.registerGroup(timelineSnappingGroup);
    settings.register(timelineFollowPlayhead);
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

    menus.contribute(
      createActionMenuItem({
        id: "timeline.fit.item",
        menu: timelineMenu,
        action: fit,
        group: "view",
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
        actions: {
          fit,
          toggleFollowPlayhead,
          toggleSnapping,
          toggleGridSnapping,
          setSnapPosition,
        },
        menu: timelineMenu,
        settings: {
          followPlayhead: timelineFollowPlayhead,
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
