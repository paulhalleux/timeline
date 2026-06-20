import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { useStore } from "@ptl/store/react";

import { ShortcutsSettings } from "./shortcuts-settings";
import { timelinePlugin } from "@/platform/timeline-plugin";

/** First settings surface with appearance, editing, and shortcut views. */
export const SettingsModal = ({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[min(780px,calc(100vh-2rem))] w-[min(1120px,calc(100vw-2rem))] max-w-none grid-rows-[auto_1fr_auto] p-0 sm:max-w-none">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Configure the editor and keyboard workflow.</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="general" className="min-h-0 flex-row gap-0 border-y">
          <TabsList className="h-full w-56 shrink-0 flex-col items-stretch justify-start rounded-none border-r bg-muted/20 p-3">
            <TabsTrigger value="general" className="justify-start">
              General
            </TabsTrigger>
            <TabsTrigger value="editor" className="justify-start">
              Editor
            </TabsTrigger>
            <TabsTrigger value="timeline" className="justify-start">
              Timeline
            </TabsTrigger>
            <TabsTrigger value="shortcuts" className="justify-start">
              Shortcuts
            </TabsTrigger>
          </TabsList>
          <TabsContent value="general" className="min-w-0 flex-1 overflow-auto p-5">
            <SettingsSection title="Appearance">
              <SettingsRow label="Theme" description="Use the system color preference.">
                <select className="h-8 rounded-md border bg-background px-2 text-xs">
                  <option>System</option>
                  <option>Dark</option>
                  <option>Light</option>
                </select>
              </SettingsRow>
              <SettingsRow
                label="Interface density"
                description="Controls spacing across tools and menus."
              >
                <select className="h-8 rounded-md border bg-background px-2 text-xs">
                  <option>Compact</option>
                  <option>Comfortable</option>
                </select>
              </SettingsRow>
            </SettingsSection>
          </TabsContent>
          <TabsContent value="timeline" className="min-w-0 flex-1 overflow-auto p-5">
            <TimelineSettings />
          </TabsContent>
          <TabsContent value="editor" className="min-w-0 flex-1 overflow-auto p-5">
            <SettingsSection title="Subtitle editor">
              <SettingsRow
                label="Default frame rate"
                description="Used to calculate cue boundaries."
              >
                <Input className="h-8 w-24 text-xs" defaultValue="25" />
              </SettingsRow>
              <SettingsRow
                label="Snap distance"
                description="Pixel threshold for cue timing snaps."
              >
                <Input className="h-8 w-24 text-xs" defaultValue="8" />
              </SettingsRow>
            </SettingsSection>
          </TabsContent>
          <TabsContent value="shortcuts" className="min-w-0 flex-1 overflow-hidden p-5">
            <ShortcutsSettings />
          </TabsContent>
        </Tabs>
        <DialogFooter className="m-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const SettingsSection = ({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}) => (
  <section>
    <h3 className="mb-3 text-sm font-medium">{title}</h3>
    <div className="space-y-3">{children}</div>
  </section>
);

const TimelineSettings = () => {
  const platform = usePlatform();
  const timeline = platform.plugins.get(timelinePlugin);
  const followPlayhead = useStore(platform.settings.select(timeline.settings.followPlayhead));
  const snapping = useStore(platform.settings.select(timeline.settings.snapping));
  const gridSnapping = useStore(platform.settings.select(timeline.settings.gridSnapping));
  const threshold = useStore(platform.settings.select(timeline.settings.snapThreshold));
  const gridSize = useStore(platform.settings.select(timeline.settings.gridSize));

  return (
    <div className="space-y-8">
      <SettingsSection title="Playback">
        <SettingsRow
          label="Keep playhead centered"
          description="Best-effort viewport following while the timeline is playing."
        >
          <input
            aria-label="Keep timeline playhead centered"
            type="checkbox"
            checked={followPlayhead}
            onChange={(event) =>
              platform.settings.set(timeline.settings.followPlayhead, event.currentTarget.checked)
            }
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Snapping">
        <SettingsRow
          label="Snap to edit points"
          description="Snap cue edges to other cues and the timeline boundary."
        >
          <input
            aria-label="Snap to timeline edit points"
            type="checkbox"
            checked={snapping}
            onChange={(event) =>
              platform.settings.set(timeline.settings.snapping, event.currentTarget.checked)
            }
          />
        </SettingsRow>
        <SettingsRow label="Snap to grid" description="Snap cue edits to fixed time intervals.">
          <input
            aria-label="Snap to timeline grid"
            type="checkbox"
            checked={gridSnapping}
            onChange={(event) =>
              platform.settings.set(timeline.settings.gridSnapping, event.currentTarget.checked)
            }
          />
        </SettingsRow>
        <SettingsRow
          label="Snap threshold"
          description="Maximum pointer distance from a snap target."
        >
          <Input
            aria-label="Timeline snap threshold"
            className="h-8 w-24 text-xs"
            type="number"
            min={1}
            max={32}
            value={threshold}
            onChange={(event) =>
              platform.settings.set(
                timeline.settings.snapThreshold,
                Number(event.currentTarget.value),
              )
            }
          />
        </SettingsRow>
        <SettingsRow label="Grid interval" description="Timeline grid spacing in milliseconds.">
          <Input
            aria-label="Timeline grid interval"
            className="h-8 w-24 text-xs"
            type="number"
            min={10}
            max={10_000}
            step={10}
            value={gridSize}
            onChange={(event) =>
              platform.settings.set(timeline.settings.gridSize, Number(event.currentTarget.value))
            }
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

const SettingsRow = ({
  label,
  description,
  children,
}: {
  readonly label: string;
  readonly description: string;
  readonly children: React.ReactNode;
}) => (
  <>
    <div className="flex items-center justify-between gap-6">
      <div>
        <div className="text-xs font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      {children}
    </div>
    <Separator />
  </>
);
