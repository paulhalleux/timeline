import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@ptl/ui";
import { Download } from "lucide-react";
import { subtitlePlugin } from "@subtitle/platform";

import { downloadSubtitleExport } from "@/platform/browser-download";

/** Direct export menu for the cue-list toolbar. */
export const CueListExportMenu = ({ onError }: { readonly onError: (message: string) => void }) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const formats = useStore(subtitle.editor.formats);
  const exportAs = async (format: (typeof formats)[number]): Promise<void> => {
    try {
      const result = await platform.actions.execute(subtitle.actions.exportSubtitle, {
        format,
        acknowledgeLosses: false,
      });
      downloadSubtitleExport(result, documentState.source?.fileName ?? "subtitles");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Unable to export subtitles");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Export subtitle document"
            disabled={!documentState.document}
          >
            <Download />
          </Button>
        }
      />
      <DropdownMenuContent align="start">
        {formats.map((format) => (
          <DropdownMenuItem key={format.id} onClick={() => void exportAs(format)}>
            {format.name}
            <span className="ml-auto text-[10px] text-muted-foreground">
              .{format.extensions[0] ?? format.id}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
