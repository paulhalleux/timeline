import type { ComponentType } from "react";
import { createExtensionPoint } from "@ptl/platform-core";
import type { SubtitleCue } from "@subtitle/core";
import type { SubtitleFormatCapabilities } from "@subtitle/format-api";

/** Props supplied to contributed format-specific Inspector sections. */
export interface InspectorSectionProps {
  readonly cues: readonly SubtitleCue[];
  readonly formatId?: string;
  readonly capabilities?: SubtitleFormatCapabilities;
}

/** Format- or feature-specific section contributed to the Inspector. */
export interface InspectorSectionContribution {
  readonly id: string;
  readonly order?: number;
  readonly applies: (props: InspectorSectionProps) => boolean;
  readonly component: ComponentType<InspectorSectionProps>;
}

/** Extensible sections rendered after canonical Inspector fields. */
export const inspectorSections = createExtensionPoint<InspectorSectionContribution>({
  id: "editor.inspector.sections",
  key: (section) => section.id,
  duplicates: "error",
  order: (section) => section.order ?? 0,
});
