import { useStore } from "@ptl/store/react";
import { usePlatform } from "@ptl/platform-react";
import { Input, Separator, Textarea } from "@ptl/ui";
import { defaultSubtitleFormat, subtitlePlugin } from "@subtitle/platform";
import type { SubtitleDocumentMetadata, SubtitleTrackKind } from "@subtitle/core";
import { PropertySelect } from "@/components/common/property-select";
import { documentInspectorSections } from "@/platform/inspector-definitions";

/** Global subtitle document metadata, format preference, and track configuration. */
export const DocumentInspector = () => {
  const platform = usePlatform();
  const subtitle = platform.plugins.get(subtitlePlugin);
  const documentState = useStore(subtitle.editor.documentState);
  const formats = useStore(subtitle.editor.formats);
  const sections = useStore(platform.extensions.select(documentInspectorSections));
  const preferredFormat = useStore(platform.settings.select(defaultSubtitleFormat));
  const document = documentState.document;
  if (!document) {
    return (
      <div className="grid h-full place-items-center p-4 text-center text-xs text-muted-foreground">
        Open or create a subtitle document to configure it.
      </div>
    );
  }

  const updateMetadata = (changes: Partial<SubtitleDocumentMetadata>, property: string): void => {
    void platform.actions.execute(subtitle.actions.updateDocumentMetadata, {
      metadata: { ...document.metadata, ...changes },
      groupId: `document:metadata:${property}`,
    });
  };
  const track = document.tracks[0];
  const formatId = documentState.source?.formatId;
  const capabilities = formats.find((format) => format.id === formatId)?.capabilities;
  const updateTrack = (
    changes: Partial<Pick<NonNullable<typeof track>, "kind" | "label" | "language">>,
    property: string,
  ): void => {
    if (!track) return;
    void platform.actions.execute(subtitle.actions.updateTrackProperties, {
      trackId: track.id,
      properties: {
        kind: changes.kind ?? track.kind,
        label: changes.label ?? track.label,
        language: changes.language ?? track.language,
      },
      groupId: `document:track:${track.id}:${property}`,
    });
  };

  return (
    <div className="h-full min-h-0 overflow-auto">
      <section className="space-y-3 p-3">
        <div>
          <h3 className="text-xs font-medium">Document</h3>
          <p className="mt-0.5 truncate font-mono text-[9px] text-muted-foreground">
            {documentState.source?.fileName ?? document.id}
          </p>
        </div>
        <label
          htmlFor="document-title"
          className="block space-y-1 text-[10px] text-muted-foreground"
        >
          Title
          <Input
            id="document-title"
            value={document.metadata.title ?? ""}
            className="h-8 text-[11px] text-foreground"
            onChange={(event) =>
              updateMetadata({ title: event.currentTarget.value || undefined }, "title")
            }
          />
        </label>
        <label
          htmlFor="document-description"
          className="block space-y-1 text-[10px] text-muted-foreground"
        >
          Description
          <Textarea
            id="document-description"
            value={document.metadata.description ?? ""}
            className="min-h-20 resize-y text-[11px] text-foreground"
            onChange={(event) =>
              updateMetadata({ description: event.currentTarget.value || undefined }, "description")
            }
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label
            htmlFor="document-language"
            className="space-y-1 text-[10px] text-muted-foreground"
          >
            Language
            <Input
              id="document-language"
              value={document.metadata.language ?? ""}
              placeholder="en"
              className="h-8 text-[11px] text-foreground"
              onChange={(event) =>
                updateMetadata({ language: event.currentTarget.value || undefined }, "language")
              }
            />
          </label>
          <label htmlFor="document-format" className="space-y-1 text-[10px] text-muted-foreground">
            Export format
            <PropertySelect
              ariaLabel="Export format"
              value={preferredFormat}
              options={formats.map((format) => ({ value: format.id, label: format.name }))}
              onValueChange={(value) => platform.settings.set(defaultSubtitleFormat, value)}
            />
          </label>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[10px]">
          <dt className="text-muted-foreground">Source</dt>
          <dd>
            {formats.find((format) => format.id === documentState.source?.formatId)?.name ??
              "Canonical"}
          </dd>
          <dt className="text-muted-foreground">Cues</dt>
          <dd>{document.tracks.reduce((count, candidate) => count + candidate.cues.length, 0)}</dd>
          <dt className="text-muted-foreground">Styles</dt>
          <dd>{document.styles.length}</dd>
        </dl>
      </section>
      {track ? (
        <>
          <Separator />
          <section className="space-y-3 p-3">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Primary track
            </h3>
            <label
              htmlFor="track-label"
              className="block space-y-1 text-[10px] text-muted-foreground"
            >
              Label
              <Input
                id="track-label"
                value={track.label ?? ""}
                className="h-8 text-[11px] text-foreground"
                onChange={(event) =>
                  updateTrack({ label: event.currentTarget.value || undefined }, "label")
                }
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor="track-kind" className="space-y-1 text-[10px] text-muted-foreground">
                Kind
                <PropertySelect
                  ariaLabel="Track kind"
                  value={track.kind}
                  options={[
                    { value: "subtitles", label: "Subtitles" },
                    { value: "captions", label: "Captions" },
                    { value: "descriptions", label: "Descriptions" },
                    { value: "metadata", label: "Metadata" },
                  ]}
                  onValueChange={(kind: SubtitleTrackKind) => updateTrack({ kind }, "kind")}
                />
              </label>
              <label
                htmlFor="track-language"
                className="space-y-1 text-[10px] text-muted-foreground"
              >
                Language
                <Input
                  id="track-language"
                  value={track.language ?? ""}
                  placeholder={document.metadata.language ?? "en"}
                  className="h-8 text-[11px]"
                  onChange={(event) =>
                    updateTrack({ language: event.currentTarget.value || undefined }, "language")
                  }
                />
              </label>
            </div>
          </section>
        </>
      ) : null}
      {sections
        .filter((section) => section.applies({ document, formatId, capabilities }))
        .map((section) => (
          <section.component
            key={section.id}
            document={document}
            formatId={formatId}
            capabilities={capabilities}
          />
        ))}
    </div>
  );
};
