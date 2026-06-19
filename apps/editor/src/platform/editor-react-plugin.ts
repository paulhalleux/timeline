import { createPlugin } from "@ptl/platform-core";
import { dockReactPlugin } from "@ptl/dock-react";
import {
  Captions,
  CircleAlert,
  FolderOpen,
  History,
  Play,
  Plus,
  SlidersHorizontal,
  ListVideo,
} from "lucide-react";

import { editorPlugin } from "./editor-plugin";
import { HistoryPanel } from "@/components/tools/history-panel";
import { CueListPanel } from "@/components/tools/cue-list-panel";
import { InspectorPanel } from "@/components/tools/inspector-panel";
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
        tool: editor.tools.cueList,
        component: CueListPanel,
        icon: ListVideo,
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
