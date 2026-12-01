import { Input, Separator, Textarea } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { getSubtitleExtension, setSubtitleExtension } from "@subtitle/core";
import { webVttCueExtension } from "@subtitle/format-webvtt";
import { subtitlePlugin } from "@subtitle/platform";

import type { InspectorSectionProps } from "@/platform/inspector-definitions";

/** WebVTT-native identifiers, classes, and raw cue settings. */
export const WebVttCueInspector = ({ cues }: InspectorSectionProps) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const cue = cues[0];
  const native = cue ? getSubtitleExtension(cue.extensions, webVttCueExtension) : undefined;
  if (!cue || !native) return null;

  const update = (changes: Partial<typeof native>, property: string): void => {
    for (const candidate of cues) {
      const candidateNative = getSubtitleExtension(candidate.extensions, webVttCueExtension);
      if (!candidateNative) continue;
      void platform.actions.execute(subtitle.actions.updateCueProperties, {
        cueId: candidate.id,
        properties: {
          settings: candidate.settings,
          styleIds: candidate.styleIds,
          metadata: candidate.metadata,
          extensions: setSubtitleExtension(candidate.extensions, webVttCueExtension, {
            ...candidateNative,
            ...changes,
          }),
        },
        groupId: `webvtt:${property}:${cues.map((item) => item.id).join(",")}`,
      });
    }
  };

  return (
    <>
      <Separator />
      <section className="space-y-3 p-3">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          WebVTT cue
        </h3>
        <label htmlFor="webvtt-identifier" className="space-y-1 text-[10px] text-muted-foreground">
          Identifier
          <Input
            id="webvtt-identifier"
            aria-label="WebVTT cue identifier"
            value={native.identifier ?? ""}
            className="h-8 text-[11px] text-foreground"
            onChange={(event) =>
              update({ identifier: event.currentTarget.value || undefined }, "identifier")
            }
          />
        </label>
        <label htmlFor="webvtt-classes" className="space-y-1 text-[10px] text-muted-foreground">
          Classes
          <Input
            id="webvtt-classes"
            aria-label="WebVTT cue classes"
            value={native.classes.join(", ")}
            className="h-8 text-[11px] text-foreground"
            onChange={(event) =>
              update(
                {
                  classes: event.currentTarget.value
                    .split(",")
                    .map((value) => value.trim())
                    .filter(Boolean),
                },
                "classes",
              )
            }
          />
        </label>
        <label htmlFor="webvtt-settings" className="space-y-1 text-[10px] text-muted-foreground">
          Native settings
          <Textarea
            id="webvtt-settings"
            aria-label="WebVTT raw cue settings"
            value={native.rawSettings.join(" ")}
            className="min-h-16 font-mono text-[10px] text-foreground"
            onChange={(event) =>
              update(
                {
                  rawSettings: event.currentTarget.value.split(/\s+/).filter(Boolean),
                },
                "settings",
              )
            }
          />
        </label>
      </section>
    </>
  );
};
