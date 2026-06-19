import {
  createContextKey,
  createExtensionPoint,
  createMenu,
  createMenuRoot,
  createSetting,
  createSettingsGroup,
  createSettingsPage,
} from "../../index";
import type { DocumentExporter, DocumentImporter } from "./document-types";

/** Whether the fixture currently has an open document. */
export const hasOpenDocument = createContextKey({
  id: "document.open",
  defaultValue: false,
});

/** Whether the open fixture document has unsaved edits. */
export const documentDirty = createContextKey({
  id: "document.dirty",
  defaultValue: false,
});

/** Import capabilities supplied by installed format plugins. */
export const documentImporters = createExtensionPoint<DocumentImporter>({
  id: "document.importers",
  key: (importer) => importer.id,
});

/** Export capabilities supplied by installed format plugins. */
export const documentExporters = createExtensionPoint<DocumentExporter>({
  id: "document.exporters",
  key: (exporter) => exporter.id,
});

/** Root File menu used by the fixture. */
export const fileMenu = createMenuRoot({
  id: "main.file",
  title: "File",
  groupOrder: ["save", "export"],
});

/** Submenu populated from exporter contributions. */
export const exportAsMenu = createMenu({
  id: "file.exportAs",
  title: "Export As",
});

/** Top-level settings page owned by the document plugin. */
export const documentSettingsPage = createSettingsPage({
  id: "document",
  title: "Document",
  order: 100,
});

/** General document settings group. */
export const documentGeneralSettings = createSettingsGroup({
  id: "document.general",
  title: "General",
  page: documentSettingsPage,
});

/** Typed auto-save preference used by persistence tests. */
export const autoSaveSetting = createSetting({
  id: "document.autoSave",
  title: "Auto save",
  group: documentGeneralSettings,
  defaultValue: false,
  control: { type: "boolean" },
});
