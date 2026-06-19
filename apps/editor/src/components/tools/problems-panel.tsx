import { CheckCircle2, TriangleAlert } from "lucide-react";

/** Validation and export diagnostics tool. */
export const ProblemsPanel = () => (
  <div className="space-y-1 p-2 text-xs">
    <div className="flex items-start gap-2 rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">
      <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      Caption 12 exceeds the recommended reading speed.
    </div>
    <div className="flex items-center gap-2 p-2 text-muted-foreground">
      <CheckCircle2 className="size-3.5 text-emerald-500" />
      27 checks passed
    </div>
  </div>
);
