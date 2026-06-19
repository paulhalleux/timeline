import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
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

/** First settings surface with appearance, editing, and shortcut views. */
export const SettingsModal = ({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) => {
  const platform = usePlatform();
  const shortcuts = useStore(platform.keymap.shortcuts);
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
          <TabsContent value="shortcuts" className="min-w-0 flex-1 overflow-auto p-5">
            <div className="mb-3 text-sm font-medium">Keyboard shortcuts</div>
            <div className="space-y-1">
              {shortcuts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No custom shortcuts are registered yet.
                </p>
              ) : (
                shortcuts.map((shortcut) => (
                  <div
                    key={shortcut.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                  >
                    <span>{shortcut.action.title}</span>
                    <kbd className="rounded border bg-muted px-2 py-1 font-mono">
                      {shortcut.displayLabel}
                    </kbd>
                  </div>
                ))
              )}
            </div>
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
