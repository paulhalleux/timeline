import { RotateCcw } from "lucide-react";

/** Recent editor command history. */
export const HistoryPanel = () => (
  <div className="space-y-1 p-2 text-xs">
    {["Adjust caption timing", "Move caption", "Edit text", "Import media"].map((label, index) => (
      <div
        key={label}
        className="flex items-center gap-2 rounded px-2 py-1.5 text-muted-foreground hover:bg-muted"
      >
        <RotateCcw className="size-3" />
        <span className={index === 0 ? "text-foreground" : ""}>{label}</span>
      </div>
    ))}
  </div>
);
