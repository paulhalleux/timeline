import { Input, Separator, Textarea } from "@ptl/ui";

/** Property inspector for the selected timeline item. */
export const InspectorPanel = () => (
  <div className="space-y-4 p-3 text-xs">
    <div>
      <div className="mb-2 font-medium">Caption</div>
      <Textarea
        className="min-h-20 resize-none text-xs"
        defaultValue="We built the workflow around the story, not the other way around."
      />
    </div>
    <Separator />
    <div className="grid grid-cols-2 gap-2">
      <label htmlFor="caption-start" className="space-y-1 text-muted-foreground">
        <span>Start</span>
        <Input id="caption-start" className="h-7 text-xs" defaultValue="00:00:18.400" />
      </label>
      <label htmlFor="caption-end" className="space-y-1 text-muted-foreground">
        <span>End</span>
        <Input id="caption-end" className="h-7 text-xs" defaultValue="00:00:22.120" />
      </label>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label htmlFor="caption-position-x" className="space-y-1 text-muted-foreground">
        <span>Position X</span>
        <Input id="caption-position-x" className="h-7 text-xs" defaultValue="50%" />
      </label>
      <label htmlFor="caption-position-y" className="space-y-1 text-muted-foreground">
        <span>Position Y</span>
        <Input id="caption-position-y" className="h-7 text-xs" defaultValue="86%" />
      </label>
    </div>
  </div>
);
