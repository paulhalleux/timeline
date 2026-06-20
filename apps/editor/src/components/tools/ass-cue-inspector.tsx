import { Input, Separator } from "@ptl/ui";
import { usePlatform } from "@ptl/platform-react";
import { assCueExtension } from "@subtitle/format-ass";
import { getSubtitleExtension, setSubtitleExtension } from "@subtitle/core";
import { subtitlePlugin } from "@subtitle/platform";
import type { InspectorSectionProps } from "@/platform/inspector-definitions";

/** ASS/SSA-native cue fields retained for lossless same-format export. */
export const AssCueInspector = ({ cues }: InspectorSectionProps) => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const cue = cues[0];
  const native = cue ? getSubtitleExtension(cue.extensions, assCueExtension) : undefined;
  if (!native) return null;

  const update = (changes: Partial<typeof native>): void => {
    for (const candidate of cues) {
      const candidateNative = getSubtitleExtension(candidate.extensions, assCueExtension);
      if (!candidateNative) continue;
      void platform.actions.execute(subtitle.actions.updateCueProperties, {
        cueId: candidate.id,
        properties: {
          settings: candidate.settings,
          styleIds: candidate.styleIds,
          metadata: candidate.metadata,
          extensions: setSubtitleExtension(candidate.extensions, assCueExtension, {
            ...candidateNative,
            ...changes,
          }),
        },
        groupId: `ass:${cues.map((item) => item.id).join(",")}`,
      });
    }
  };

  return (
    <>
      <Separator />
      <section className="space-y-3 p-3">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          ASS event
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <label htmlFor="ass-layer" className="space-y-1 text-[10px] text-muted-foreground">
            Layer
            <Input
              id="ass-layer"
              aria-label="ASS layer"
              type="number"
              value={native.layer}
              className="h-8 font-mono text-[11px] text-foreground"
              onChange={(event) => update({ layer: Number(event.currentTarget.value) || 0 })}
            />
          </label>
          <label htmlFor="ass-style" className="space-y-1 text-[10px] text-muted-foreground">
            Style
            <Input
              id="ass-style"
              aria-label="ASS style"
              value={native.styleName ?? ""}
              className="h-8 text-[11px] text-foreground"
              onChange={(event) => update({ styleName: event.currentTarget.value || undefined })}
            />
          </label>
          <label htmlFor="ass-actor" className="space-y-1 text-[10px] text-muted-foreground">
            Actor
            <Input
              id="ass-actor"
              aria-label="ASS actor"
              value={native.actor ?? ""}
              className="h-8 text-[11px] text-foreground"
              onChange={(event) => update({ actor: event.currentTarget.value || undefined })}
            />
          </label>
          <label htmlFor="ass-effect" className="space-y-1 text-[10px] text-muted-foreground">
            Effect
            <Input
              id="ass-effect"
              aria-label="ASS effect"
              value={native.effect ?? ""}
              className="h-8 text-[11px] text-foreground"
              onChange={(event) => update({ effect: event.currentTarget.value || undefined })}
            />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(["left", "right", "vertical"] as const).map((side) => (
            <label
              key={side}
              htmlFor={`ass-margin-${side}`}
              className="space-y-1 text-[10px] capitalize text-muted-foreground"
            >
              {side}
              <Input
                id={`ass-margin-${side}`}
                aria-label={`ASS ${side} margin`}
                type="number"
                min={0}
                value={native.margins?.[side] ?? 0}
                className="h-8 font-mono text-[11px] text-foreground"
                onChange={(event) =>
                  update({
                    margins: {
                      left: native.margins?.left ?? 0,
                      right: native.margins?.right ?? 0,
                      vertical: native.margins?.vertical ?? 0,
                      [side]: Math.max(0, Number(event.currentTarget.value) || 0),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
        <label
          htmlFor="ass-comment"
          className="flex items-center gap-2 text-[10px] text-muted-foreground"
        >
          <input
            id="ass-comment"
            aria-label="ASS comment event"
            type="checkbox"
            checked={native.comment}
            onChange={(event) => update({ comment: event.currentTarget.checked })}
          />
          Comment event
        </label>
      </section>
    </>
  );
};
