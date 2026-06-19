import { createPlugin, createSetting, createSettingsGroup } from "../../index";
import { documentPlugin } from "./document-plugin";
import type { DocumentExporter, DocumentImporter } from "./document-types";

/**
 * Creates a format plugin that contributes document import/export capabilities.
 *
 * @param id - Stable format identifier used in contributions and settings.
 * @param title - Human-readable format title.
 * @returns A plugin definition depending on the document host plugin.
 */
export const createFormatPlugin = (id: "format-a" | "format-b", title: string) =>
  createPlugin({
    id: `document.${id}`,
    dependencies: [documentPlugin] as const,
    setup({ dependencies, extensions, settings }) {
      const document = dependencies.get(documentPlugin);
      const importer: DocumentImporter = {
        id,
        title,
        import(source) {
          return { content: source, dirty: false };
        },
      };
      const exporter: DocumentExporter = {
        id,
        title,
        export(state) {
          return `${id}:${state.content}`;
        },
      };
      extensions.contribute(document.extensionPoints.importers, importer);
      extensions.contribute(document.extensionPoints.exporters, exporter);

      const group = createSettingsGroup({
        id: `document.${id}`,
        title,
        page: document.settingsPages.document,
      });
      const lineEnding = createSetting({
        id: `document.${id}.lineEnding`,
        title: "Line ending",
        group,
        defaultValue: "lf" as "lf" | "crlf",
        control: {
          type: "select",
          options: [
            { value: "lf" as const, title: "LF" },
            { value: "crlf" as const, title: "CRLF" },
          ],
        },
        validate(value) {
          if (value !== "lf" && value !== "crlf") {
            throw new Error("Invalid line ending");
          }
          return value;
        },
      });
      settings.registerGroup(group);
      settings.register(lineEnding);
      return { expose: { importer, exporter, settings: { lineEnding } } };
    },
  });

/** First concrete document format fixture plugin. */
export const formatAPlugin = createFormatPlugin("format-a", "Format A");
/** Second concrete document format fixture plugin. */
export const formatBPlugin = createFormatPlugin("format-b", "Format B");
