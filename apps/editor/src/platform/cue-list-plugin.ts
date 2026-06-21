import { createAction, createPlugin } from "@ptl/platform-core";
import { createTool, dockPlugin } from "@ptl/dock-core";
import { dockReactPlugin } from "@ptl/dock-react";
import {
  Download,
  FilePlus2,
  Film,
  FolderOpen,
  ListVideo,
  Merge,
  Plus,
  Scissors,
  Trash2,
} from "lucide-react";
import { defaultSubtitleFormat, subtitleHasDocument, subtitlePlugin } from "@subtitle/platform";

import { CueListPanel } from "@/components/tools/cue-list-panel";
import { downloadSubtitleExport } from "./browser-download";
import { inferBrowserMediaType, pickBrowserFile } from "./browser-file-picker";

/** Owns the cue navigator Dock tool and renderer. */
export const cueListPlugin = createPlugin({
  id: "editor.cue-list",
  dependencies: [dockPlugin, dockReactPlugin, subtitlePlugin] as const,
  setup({ actions, dependencies, extensions, settings }) {
    const dock = dependencies.get(dockPlugin);
    const dockReact = dependencies.get(dockReactPlugin);
    const subtitle = dependencies.get(subtitlePlugin);
    const openSubtitle = actions.register(
      createAction({
        id: "editor.cueList.openSubtitle",
        title: "Open subtitle document",
        category: "Subtitle",
        handler: async () => {
          const file = await pickBrowserFile(
            ".srt,.vtt,.ass,.ssa,text/srt,text/vtt,application/x-subrip",
          );
          if (!file) return;
          await subtitle.editor.open({
            fileName: file.name,
            mimeType: file.type || undefined,
            bytes: new Uint8Array(await file.arrayBuffer()),
          });
        },
      }),
    );
    const openMedia = actions.register(
      createAction({
        id: "editor.cueList.openMedia",
        title: "Open media",
        category: "Subtitle",
        handler: async () => {
          const file = await pickBrowserFile("audio/*,video/*,.mkv,.mov,.m4v");
          if (!file) return;
          await subtitle.importMedia({
            name: file.name,
            type: inferBrowserMediaType(file),
            data: await file.arrayBuffer(),
          });
        },
      }),
    );
    const exportSubtitle = actions.register(
      createAction({
        id: "editor.cueList.exportSubtitle",
        title: "Export subtitle document",
        category: "Subtitle",
        enabled: subtitleHasDocument,
        handler: async () => {
          const formatId = settings.get(defaultSubtitleFormat);
          const format = subtitle.editor.formats
            .get()
            .find((candidate) => candidate.id === formatId);
          if (!format) throw new TypeError(`Unknown subtitle format "${formatId}"`);
          const result = await subtitle.editor.export({
            format,
            acknowledgeLosses: false,
          });
          downloadSubtitleExport(
            result,
            subtitle.editor.documentState.get().source?.fileName ?? "subtitles",
          );
        },
      }),
    );
    const tool = createTool({
      id: "editor.cue-list",
      title: "Cues",
      defaultPlacement: "left-top",
      defaultPanelVisible: true,
      allowedPlacements: ["left-top", "left-bottom", "right-top", "right-bottom"],
      constraints: { minWidth: 280, preferredWidth: 320, maxWidth: 480 },
      headerActions: [
        subtitle.actions.newSubtitle,
        openSubtitle,
        openMedia,
        exportSubtitle,
        subtitle.actions.addCue,
        subtitle.actions.splitCue,
        subtitle.actions.mergeCues,
        subtitle.actions.deleteCues,
      ],
    });
    extensions.contribute(dock.tools, tool);
    extensions.contribute(dockReact.toolRenderers, {
      tool,
      component: CueListPanel,
      icon: ListVideo,
      headerActionIcons: {
        [subtitle.actions.newSubtitle.id]: FilePlus2,
        [openSubtitle.id]: FolderOpen,
        [openMedia.id]: Film,
        [exportSubtitle.id]: Download,
        [subtitle.actions.addCue.id]: Plus,
        [subtitle.actions.splitCue.id]: Scissors,
        [subtitle.actions.mergeCues.id]: Merge,
        [subtitle.actions.deleteCues.id]: Trash2,
      },
    });
    return { expose: { tool, actions: { openSubtitle, openMedia, exportSubtitle } } };
  },
});
