import { Input, Separator } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import type { CuePresentationSettings, SubtitleCue } from "@subtitle/core";
import type { SubtitleFormatCapabilities } from "@subtitle/format-api";
import { subtitlePlugin } from "@subtitle/platform";
import { PropertySelect } from "@/components/common/property-select";

/** Shared presentation editor for a multi-cue selection. */
export const BulkCueInspector = ({
  cues,
  capabilities,
}: {
  readonly cues: readonly SubtitleCue[];
  readonly capabilities?: SubtitleFormatCapabilities;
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
    <>
      <section className="space-y-1 p-3">
        <h3 className="text-xs font-medium">{cues.length} cues selected</h3>
        <p className="text-[10px] text-muted-foreground">
          Presentation changes apply to every selected cue.
        </p>
      </section>
      {capabilities?.positioning ? (
        <>
          <Separator />
          <section className="space-y-3 p-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Presentation
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="bulk-horizontal-align"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Horizontal
                <PropertySelect
                  ariaLabel="Bulk horizontal alignment"
                  value={first.settings.horizontalAlign ?? "center"}
                  options={[
                    { value: "start", label: "Start" },
                    { value: "center", label: "Center" },
                    { value: "end", label: "End" },
                  ]}
                  onValueChange={(horizontalAlign) =>
                    update({ horizontalAlign }, "horizontal-align")
                  }
                />
              </label>
              <label
                htmlFor="bulk-vertical-align"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Vertical
                <PropertySelect
                  ariaLabel="Bulk vertical alignment"
                  value={first.settings.verticalAlign ?? "bottom"}
                  options={[
                    { value: "top", label: "Top" },
                    { value: "middle", label: "Middle" },
                    { value: "bottom", label: "Bottom" },
                  ]}
                  onValueChange={(verticalAlign) => update({ verticalAlign }, "vertical-align")}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="bulk-cue-x" className="space-y-1 text-[10px] text-muted-foreground">
                X %
                <Input
                  id="bulk-cue-x"
                  aria-label="Bulk cue horizontal position"
                  type="number"
                  min={0}
                  max={100}
                  value={first.settings.position?.x?.value ?? 5}
                  className="h-8"
                  onChange={(event) =>
                    update(
                      {
                        position: {
                          ...first.settings.position,
                          x: { value: Number(event.currentTarget.value), unit: "%" },
                        },
                      },
                      "position-x",
                    )
                  }
                />
              </label>
              <label htmlFor="bulk-cue-y" className="space-y-1 text-[10px] text-muted-foreground">
                Y %
                <Input
                  id="bulk-cue-y"
                  aria-label="Bulk cue vertical position"
                  type="number"
                  min={0}
                  max={100}
                  value={first.settings.position?.y?.value ?? 75}
                  className="h-8"
                  onChange={(event) =>
                    update(
                      {
                        position: {
                          ...first.settings.position,
                          y: { value: Number(event.currentTarget.value), unit: "%" },
                        },
                      },
                      "position-y",
                    )
                  }
                />
              </label>
            </div>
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
                  value={first.settings.size?.width?.value ?? 90}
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
                  value={first.settings.size?.height?.value ?? 20}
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
            <div className="grid grid-cols-2 gap-2">
              <label
                htmlFor="bulk-writing-mode"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Writing
                <PropertySelect
                  ariaLabel="Bulk cue writing mode"
                  value={first.settings.writingMode ?? "horizontal"}
                  options={[
                    { value: "horizontal", label: "Horizontal" },
                    { value: "vertical-rl", label: "Vertical RL" },
                    { value: "vertical-lr", label: "Vertical LR" },
                  ]}
                  onValueChange={(writingMode) => update({ writingMode }, "writing-mode")}
                />
              </label>
              <label
                htmlFor="bulk-direction"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Direction
                <PropertySelect
                  ariaLabel="Bulk cue text direction"
                  value={first.settings.direction ?? "auto"}
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "ltr", label: "Left to right" },
                    { value: "rtl", label: "Right to left" },
                  ]}
                  onValueChange={(direction) => update({ direction }, "direction")}
                />
              </label>
            </div>
          </section>
        </>
      ) : null}
    </>
  );
};
