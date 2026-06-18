import { describe, expect, test } from "bun:test";
import { createStore } from "@ptl/store";

import {
  createExtensionPoint,
  createPlatform,
  createPlugin,
  DerivedContributionError,
  DuplicateDerivedContributionKeyError,
} from "../index";

interface Exporter {
  readonly id: string;
  readonly title: string;
}

interface MenuItem {
  readonly id: string;
  readonly title: string;
}

const createFixture = () => {
  const exporters = createExtensionPoint<Exporter>({
    id: "subtitle.exporters",
    key: (exporter) => exporter.id,
    duplicates: "replace",
  });
  const menuItems = createExtensionPoint<MenuItem>({
    id: "menu.items",
    key: (item) => item.id,
  });
  const contracts = createPlugin({
    id: "contracts",
    setup() {
      return { expose: { exporters, menuItems } };
    },
  });

  return { contracts, exporters, menuItems };
};

describe("derived contributions", () => {
  test("projects initial and future extension values with keyed reconciliation", async () => {
    const { contracts, exporters, menuItems } = createFixture();
    const projection = createPlugin({
      id: "projection",
      dependencies: [contracts] as const,
      setup({ dependencies, extensions }) {
        const points = dependencies.get(contracts);
        const derived = extensions.derive({
          id: "exporter-menu-items",
          source: points.exporters,
          target: points.menuItems,
          key: (item) => item.id,
          derive: (values) =>
            values.map((exporter) => ({
              id: `export.${exporter.id}`,
              title: `Export as ${exporter.title}`,
            })),
        });
        return { expose: { derived } };
      },
    });
    const formats = createPlugin({
      id: "formats",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        return {
          expose: {
            add(exporter: Exporter) {
              return extensions.contribute(exporters, exporter);
            },
          },
        };
      },
    });
    const platform = createPlatform({
      plugins: [projection, formats, contracts],
    });

    await platform.start();
    expect(platform.extensions.getAll(menuItems)).toEqual([]);

    const srt = platform.plugins.get(formats).add({
      id: "srt",
      title: "SubRip",
    });
    const firstSnapshot = platform.extensions.getAll(menuItems);
    expect(firstSnapshot).toEqual([{ id: "export.srt", title: "Export as SubRip" }]);

    platform.plugins.get(formats).add({
      id: "srt",
      title: "SubRip Subtitle",
    });
    expect(platform.extensions.getAll(menuItems)).toEqual([
      { id: "export.srt", title: "Export as SubRip Subtitle" },
    ]);
    expect(platform.extensions.getAll(menuItems)).not.toBe(firstSnapshot);

    srt.dispose();
    expect(platform.extensions.getAll(menuItems)).toEqual([
      { id: "export.srt", title: "Export as SubRip Subtitle" },
    ]);

    platform.plugins.get(projection).derived.dispose();
    expect(platform.extensions.getAll(menuItems)).toEqual([]);
    platform.plugins.get(formats).add({ id: "vtt", title: "WebVTT" });
    expect(platform.extensions.getAll(menuItems)).toEqual([]);

    await platform.dispose();
  });

  test("removes only the target matching a removed source contribution", async () => {
    const { contracts, exporters, menuItems } = createFixture();
    const formats = createPlugin({
      id: "formats",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        const srt = extensions.contribute(exporters, {
          id: "srt",
          title: "SubRip",
        });
        const vtt = extensions.contribute(exporters, {
          id: "vtt",
          title: "WebVTT",
        });
        return { expose: { srt, vtt } };
      },
    });
    const projection = createPlugin({
      id: "projection",
      dependencies: [contracts, formats] as const,
      setup({ extensions }) {
        extensions.derive({
          id: "menus",
          source: exporters,
          target: menuItems,
          key: (item) => item.id,
          derive: (values) =>
            values.map((value) => ({
              id: value.id,
              title: value.title,
            })),
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({
      plugins: [projection, formats, contracts],
    });

    await platform.start();
    const notifications: (readonly MenuItem[])[] = [];
    platform.extensions.select(menuItems).subscribe((next) => notifications.push(next));

    platform.plugins.get(formats).vtt.dispose();

    expect(platform.extensions.getAll(menuItems)).toEqual([{ id: "srt", title: "SubRip" }]);
    expect(notifications).toHaveLength(1);
    await platform.dispose();
  });

  test("retains the previous target set after failure and recovers later", async () => {
    const { contracts, exporters, menuItems } = createFixture();
    let shouldFail = false;
    const projection = createPlugin({
      id: "projection",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        const derived = extensions.derive({
          id: "recoverable",
          source: exporters,
          target: menuItems,
          key: (item) => item.id,
          derive(values) {
            if (shouldFail) throw new Error("invalid metadata");
            return values.map((value) => ({
              id: value.id,
              title: value.title,
            }));
          },
        });
        return { expose: { derived } };
      },
    });
    const formats = createPlugin({
      id: "formats",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        return {
          expose: {
            add(value: Exporter) {
              return extensions.contribute(exporters, value);
            },
          },
        };
      },
    });
    const platform = createPlatform({
      plugins: [projection, formats, contracts],
    });

    await platform.start();
    platform.plugins.get(formats).add({ id: "srt", title: "SubRip" });
    const previous = platform.extensions.getAll(menuItems);

    shouldFail = true;
    platform.plugins.get(formats).add({ id: "vtt", title: "WebVTT" });
    const failure = platform.plugins.get(projection).derived.error.get();
    expect(failure).toBeInstanceOf(DerivedContributionError);
    expect(platform.extensions.getAll(menuItems)).toBe(previous);

    shouldFail = false;
    platform.plugins.get(formats).add({ id: "ass", title: "ASS" });
    expect(platform.plugins.get(projection).derived.error.get()).toBeUndefined();
    expect(platform.extensions.getAll(menuItems).map((item) => item.id)).toEqual([
      "srt",
      "vtt",
      "ass",
    ]);
    await platform.dispose();
  });

  test("rejects duplicate derived keys without exposing a partial result", async () => {
    const { contracts, exporters, menuItems } = createFixture();
    const formats = createPlugin({
      id: "formats",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        return {
          expose: {
            add(value: Exporter) {
              return extensions.contribute(exporters, value);
            },
          },
        };
      },
    });
    const projection = createPlugin({
      id: "projection",
      dependencies: [contracts] as const,
      setup({ extensions }) {
        const derived = extensions.derive({
          id: "duplicate",
          source: exporters,
          target: menuItems,
          key: () => "same",
          derive: (values) =>
            values.map((value) => ({
              id: value.id,
              title: value.title,
            })),
        });
        return { expose: { derived } };
      },
    });
    const platform = createPlatform({
      plugins: [projection, formats, contracts],
    });

    await platform.start();
    platform.plugins.get(formats).add({ id: "srt", title: "SubRip" });
    const previous = platform.extensions.getAll(menuItems);
    platform.plugins.get(formats).add({ id: "vtt", title: "WebVTT" });

    const error = platform.plugins.get(projection).derived.error.get();
    expect(error).toBeInstanceOf(DerivedContributionError);
    expect((error as DerivedContributionError).cause).toBeInstanceOf(
      DuplicateDerivedContributionKeyError,
    );
    expect(platform.extensions.getAll(menuItems)).toBe(previous);
    await platform.dispose();
  });

  test("supports explicit store projections and one atomic target notification", async () => {
    const menuItems = createExtensionPoint<MenuItem>({
      id: "recent.menu-items",
      key: (item) => item.id,
    });
    const recent = createPlugin({
      id: "recent",
      setup({ owner }) {
        const store = owner.add(createStore({ files: [] as string[], ignored: 0 }));
        return { expose: { menuItems, store } };
      },
    });
    const projection = createPlugin({
      id: "projection",
      dependencies: [recent] as const,
      setup({ dependencies, extensions }) {
        const recentApi = dependencies.get(recent);
        extensions.derive({
          id: "recent-files",
          source: {
            id: "recent-files-store",
            store: recentApi.store,
            select: (state) => state.files,
          },
          target: recentApi.menuItems,
          key: (item) => item.id,
          derive: (files) => files.map((file) => ({ id: file, title: file })),
        });
        return { expose: {} };
      },
    });
    const platform = createPlatform({ plugins: [projection, recent] });

    await platform.start();
    const notifications: (readonly MenuItem[])[] = [];
    platform.extensions.select(menuItems).subscribe((next) => notifications.push(next));

    platform.plugins.get(recent).store.update((state) => {
      state.files = ["a.srt", "b.vtt"];
    });

    expect(platform.extensions.getAll(menuItems)).toEqual([
      { id: "a.srt", title: "a.srt" },
      { id: "b.vtt", title: "b.vtt" },
    ]);
    expect(notifications).toHaveLength(1);
    await platform.dispose();
  });
});
