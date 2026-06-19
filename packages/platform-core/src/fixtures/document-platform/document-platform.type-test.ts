import type { PluginSetupContext } from "../../plugins/plugin-types";
import type { AnyPluginDefinition } from "../../plugins/plugin-types";
import type { Platform } from "../../platform/platform-types";
import { createActionMenuItem } from "../../menus/menu-definition";
import { documentPlugin, formatAPlugin, formatBPlugin } from "./index";

/** Compile-only assertions spanning the complete fixture contracts. */
export const assertDocumentFixtureTypes = (
  platform: Platform,
  context: PluginSetupContext<readonly [typeof documentPlugin]>,
): void => {
  const document = context.dependencies.get(documentPlugin);
  context.extensions.contribute(
    document.extensionPoints.exporters,
    platform.plugins.get(formatAPlugin).exporter,
  );

  // @ts-expect-error Format B is not a declared dependency.
  context.dependencies.get(formatBPlugin);
  context.extensions.contribute(
    document.extensionPoints.exporters,
    // @ts-expect-error Importers cannot be contributed as exporters.
    platform.plugins.get(formatAPlugin).importer,
  );

  void platform.actions.execute(document.actions.export, {
    exporterId: "format-a",
  });
  // @ts-expect-error exporterId is required.
  void platform.actions.execute(document.actions.export, {});

  createActionMenuItem({
    id: "valid",
    menu: document.menus.exportAs,
    action: document.actions.export,
    input: { exporterId: "format-a" },
  });
  createActionMenuItem({
    id: "invalid",
    menu: document.menus.exportAs,
    action: document.actions.export,
    // @ts-expect-error Menu input must match the action.
    input: { format: 42 },
  });

  platform.settings.set(document.settings.autoSave, true);
  // @ts-expect-error Auto save is boolean.
  platform.settings.set(document.settings.autoSave, "yes");
  platform.context.set(document.contextKeys.hasOpenDocument, true);
  // @ts-expect-error Open-document context is boolean.
  platform.context.set(document.contextKeys.hasOpenDocument, 1);
};

export type FixturePlugin = AnyPluginDefinition;
