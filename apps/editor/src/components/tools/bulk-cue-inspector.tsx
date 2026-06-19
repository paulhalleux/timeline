import { Input, Separator } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import type { CuePresentationSettings, SubtitleCue } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";

import { AssCueInspector } from "./ass-cue-inspector";

/** Shared presentation editor for a multi-cue selection. */
export const BulkCueInspector = ({
  cues,
  formatId,
}: {
  readonly cues: readonly SubtitleCue[];
  readonly formatId?: string;
}) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const first = cues[0];
  if (!first) return null;

  const update = (changes: Partial<CuePresentationSettings>, property: string): void => {
    for (const cue of cues) {
      void platform.actions.execute(subtitle.actions.updateCueProperties, {
        cueId: cue.id,
        properties: {
          settings: { ...cue.settings, ...changes },
          styleIds: cue.styleIds,
          metadata: cue.metadata,
          extensions: cue.extensions,
        },
        groupId: `bulk:${property}:${cues.map((item) => item.id).join(",")}`,
      });
    }
  };

  return (
    <div className="h-full min-h-0 overflow-auto">
      <section className="space-y-1 p-3">
        <h3 className="text-xs font-medium">{cues.length} cues selected</h3>
        <p className="text-[10px] text-muted-foreground">
          Presentation changes apply to every selected cue.
        </p>
      </section>
      {formatId !== "srt" ? (
        <>
          <Separator />
          <section className="space-y-3 p-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Presentation
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="bulk-cue-width"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Width %
                <Input
                  id="bulk-cue-width"
                  aria-label="Bulk cue width"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={first.settings.size?.width?.value ?? 90}
                  className="h-8"
                  onChange={(event) =>
                    update(
                      {
                        size: {
                          ...first.settings.size,
                          width: {
                            value: Number(event.currentTarget.value),
                            unit: "%",
                          },
                        },
                      },
                      "width",
                    )
                  }
                />
              </label>
              <label
                htmlFor="bulk-cue-height"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Height %
                <Input
                  id="bulk-cue-height"
                  aria-label="Bulk cue height"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={first.settings.size?.height?.value ?? 20}
                  className="h-8"
                  onChange={(event) =>
                    update(
                      {
                        size: {
                          ...first.settings.size,
                          height: {
                            value: Number(event.currentTarget.value),
                            unit: "%",
                          },
                        },
                      },
                      "height",
                    )
                  }
                />
              </label>
            </div>
          </section>
        </>
      ) : null}
      {formatId === "ass" ? <AssCueInspector cues={cues} /> : null}
    </div>
  );
};
