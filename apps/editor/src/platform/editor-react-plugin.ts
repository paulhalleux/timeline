import { createPlugin } from "@ptl/platform-core";
import { dockReactPlugin } from "@ptl/dock-react";
import {
  AudioLines,
  Captions,
  CircleAlert,
  FolderOpen,
  History,
  Play,
  Plus,
  SlidersHorizontal,
} from "lucide-react";

import { editorPlugin } from "./editor-plugin";
import { HistoryPanel } from "@/components/tools/history-panel";
import { InspectorPanel } from "@/components/tools/inspector-panel";
import { MediaPanel } from "@/components/tools/media-panel";
import { ProblemsPanel } from "@/components/tools/problems-panel";
import { ProjectPanel } from "@/components/tools/project-panel";
import { SubtitleTimelinePanel } from "@/components/tools/subtitle-timeline-panel";
import { SubtitleEditorWorkspace } from "@/components/workspaces/subtitle-editor-workspace";

/** Connects editor definitions to React renderer contributions. */
export const editorReactPlugin = createPlugin({
  id: "editor.features.react",
  dependencies: [editorPlugin, dockReactPlugin] as const,
  setup({ dependencies, extensions }) {
    const editor = dependencies.get(editorPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const toolRenderers = [
      {
        tool: editor.tools.project,
        component: ProjectPanel,
        icon: FolderOpen,
      },
      {
        tool: editor.tools.history,
        component: HistoryPanel,
        icon: History,
      },
      {
        tool: editor.tools.inspector,
        component: InspectorPanel,
        icon: SlidersHorizontal,
      },
      {
        tool: editor.tools.problems,
        component: ProblemsPanel,
        icon: CircleAlert,
      },
      {
        tool: editor.tools.timeline,
        component: SubtitleTimelinePanel,
        icon: Captions,
        headerActionIcons: {
          [editor.actions.togglePlayback.id]: Play,
          [editor.actions.addCue.id]: Plus,
        },
      },
      {
        tool: editor.tools.meters,
        component: MediaPanel,
        icon: AudioLines,
      },
    ] as const;
    for (const renderer of toolRenderers) {
      extensions.contribute(dockReact.toolRenderers, renderer);
    }
    extensions.contribute(dockReact.workspaceRenderers, {
      workspace: editor.workspace,
      component: SubtitleEditorWorkspace,
    });
    return { expose: {} };
  },
});
