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
import {
  defaultSubtitleFormat,
  inspectEmptyCues,
  inspectOverlappingCues,
  inspectionMaximumLines,
  inspectionMaximumReadingSpeed,
  inspectionMinimumDuration,
  subtitlePlugin,
} from "@subtitle/platform";

import { ShortcutsSettings } from "./shortcuts-settings";
import { PropertySelect } from "@/components/common/property-select";
import { PropertySwitch } from "@/components/common/property-switch";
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
            <TabsTrigger value="timeline" className="justify-start">
              Timeline
            </TabsTrigger>
            <TabsTrigger value="inspection" className="justify-start">
              Inspection
            </TabsTrigger>
            <TabsTrigger value="shortcuts" className="justify-start">
              Shortcuts
            </TabsTrigger>
          </TabsList>
          <TabsContent value="general" className="min-w-0 flex-1 overflow-auto p-5">
            <GeneralSettings />
          </TabsContent>
          <TabsContent value="timeline" className="min-w-0 flex-1 overflow-auto p-5">
            <TimelineSettings />
          </TabsContent>
          <TabsContent value="inspection" className="min-w-0 flex-1 overflow-auto p-5">
            <InspectionSettings />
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

const GeneralSettings = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const formats = useStore(subtitle.editor.formats);
  const format = useStore(platform.settings.select(defaultSubtitleFormat));
  return (
    <SettingsSection title="Subtitle editor">
      <SettingsRow
        label="Default export format"
        description="Used by new documents and generic export commands."
      >
        <PropertySelect
          ariaLabel="Default subtitle export format"
          value={format}
          className="w-56"
          options={formats.map((candidate) => ({
            value: candidate.id,
            label: candidate.name,
          }))}
          onValueChange={(value) => platform.settings.set(defaultSubtitleFormat, value)}
        />
      </SettingsRow>
    </SettingsSection>
  );
};

const TimelineSettings = () => {
  const platform = usePlatform();
  const timeline = platform.plugins.get(timelinePlugin);
  const followPlayhead = useStore(platform.settings.select(timeline.settings.followPlayhead));
  const snapping = useStore(platform.settings.select(timeline.settings.snapping));
  const gridSnapping = useStore(platform.settings.select(timeline.settings.gridSnapping));
  const threshold = useStore(platform.settings.select(timeline.settings.snapThreshold));
  const gridSize = useStore(platform.settings.select(timeline.settings.gridSize));
  const frameRate = useStore(platform.settings.select(timeline.settings.frameRate));

  return (
    <div className="space-y-8">
      <SettingsSection title="Playback">
        <SettingsRow
          label="Keep playhead centered"
          description="Best-effort viewport following while the timeline is playing."
        >
          <PropertySwitch
            ariaLabel="Keep timeline playhead centered"
            checked={followPlayhead}
            onCheckedChange={(checked) =>
              platform.settings.set(timeline.settings.followPlayhead, checked)
            }
          />
        </SettingsRow>
        <SettingsRow
          label="Fallback frame rate"
          description="Used for frame stepping when media does not provide a detected rate."
        >
          <Input
            aria-label="Timeline fallback frame rate"
            className="h-8 w-24 text-xs"
            type="number"
            min={1}
            max={120}
            value={frameRate}
            onChange={(event) =>
              platform.settings.set(timeline.settings.frameRate, Number(event.currentTarget.value))
            }
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Snapping">
        <SettingsRow
          label="Snap to edit points"
          description="Snap cue edges to other cues and the timeline boundary."
        >
          <PropertySwitch
            ariaLabel="Snap to timeline edit points"
            checked={snapping}
            onCheckedChange={(checked) =>
              platform.settings.set(timeline.settings.snapping, checked)
            }
          />
        </SettingsRow>
        <SettingsRow label="Snap to grid" description="Snap cue edits to fixed time intervals.">
          <PropertySwitch
            ariaLabel="Snap to timeline grid"
            checked={gridSnapping}
            onCheckedChange={(checked) =>
              platform.settings.set(timeline.settings.gridSnapping, checked)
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

const InspectionSettings = () => {
  const platform = usePlatform();
  const overlaps = useStore(platform.settings.select(inspectOverlappingCues));
  const emptyCues = useStore(platform.settings.select(inspectEmptyCues));
  const minimumDuration = useStore(platform.settings.select(inspectionMinimumDuration));
  const maximumReadingSpeed = useStore(platform.settings.select(inspectionMaximumReadingSpeed));
  const maximumLines = useStore(platform.settings.select(inspectionMaximumLines));

  return (
    <div className="space-y-8">
      <SettingsSection title="Cue quality">
        <SettingsRow
          label="Overlapping cues"
          description="Report cues that begin before the previous cue ends."
        >
          <PropertySwitch
            ariaLabel="Detect overlapping subtitle cues"
            checked={overlaps}
            onCheckedChange={(checked) => platform.settings.set(inspectOverlappingCues, checked)}
          />
        </SettingsRow>
        <SettingsRow label="Empty cues" description="Report cues without visible subtitle text.">
          <PropertySwitch
            ariaLabel="Detect empty subtitle cues"
            checked={emptyCues}
            onCheckedChange={(checked) => platform.settings.set(inspectEmptyCues, checked)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title="Thresholds">
        <SettingsRow
          label="Minimum duration"
          description="Cues shorter than this are reported. Set to zero to disable."
        >
          <NumberSetting
            ariaLabel="Minimum subtitle cue duration"
            value={minimumDuration}
            min={0}
            max={10_000}
            step={50}
            suffix="ms"
            onValueChange={(value) => platform.settings.set(inspectionMinimumDuration, value)}
          />
        </SettingsRow>
        <SettingsRow
          label="Maximum reading speed"
          description="Characters per second before a cue is reported. Zero disables the rule."
        >
          <NumberSetting
            ariaLabel="Maximum subtitle reading speed"
            value={maximumReadingSpeed}
            min={0}
            max={100}
            suffix="cps"
            onValueChange={(value) => platform.settings.set(inspectionMaximumReadingSpeed, value)}
          />
        </SettingsRow>
        <SettingsRow
          label="Maximum lines"
          description="Visible lines allowed in one cue. Set to zero to disable."
        >
          <NumberSetting
            ariaLabel="Maximum subtitle cue lines"
            value={maximumLines}
            min={0}
            max={20}
            suffix="lines"
            onValueChange={(value) => platform.settings.set(inspectionMaximumLines, value)}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

const NumberSetting = ({
  ariaLabel,
  value,
  min,
  max,
  step = 1,
  suffix,
  onValueChange,
}: {
  readonly ariaLabel: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly suffix: string;
  readonly onValueChange: (value: number) => void;
}) => (
  <div className="flex items-center gap-2">
    <Input
      aria-label={ariaLabel}
      className="h-8 w-24 text-xs"
      type="number"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onValueChange(Number(event.currentTarget.value))}
    />
    <span className="w-8 text-[10px] text-muted-foreground">{suffix}</span>
  </div>
);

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
