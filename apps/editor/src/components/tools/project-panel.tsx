import { ChevronDown, FileText, Folder, Search } from "lucide-react";
import { Input } from "@ptl/ui";

/** Project and media browser tool. */
export const ProjectPanel = () => (
  <div className="flex h-full flex-col">
    <div className="border-b p-2">
      <div className="relative">
        <Search className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-7 pl-7 text-xs" placeholder="Filter project" />
      </div>
    </div>
    <div className="space-y-1 p-2 text-xs">
      <div className="flex items-center gap-1.5 rounded px-1.5 py-1 font-medium">
        <ChevronDown className="size-3" />
        <Folder className="size-3.5 text-sky-500" />
        Interview subtitles
      </div>
      {["interview-en.srt", "interview-fr.srt", "speaker-notes.txt", "style-guide.json"].map(
        (name, index) => (
          <div
            key={name}
            className={
              index === 1
                ? "ml-4 flex items-center gap-1.5 rounded bg-accent px-2 py-1.5 text-accent-foreground"
                : "ml-4 flex items-center gap-1.5 rounded px-2 py-1.5 text-muted-foreground hover:bg-muted"
            }
          >
            <FileText className="size-3.5" />
            {name}
          </div>
        ),
      )}
    </div>
  </div>
);
