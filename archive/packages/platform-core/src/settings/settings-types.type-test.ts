import { createSetting, createSettingsGroup, createSettingsPage } from "./settings-definition";
import type { SettingsService } from "./settings-types";

const page = createSettingsPage({ id: "page", title: "Page" });
const group = createSettingsGroup({ id: "group", page });
const count = createSetting({
  id: "count",
  title: "Count",
  group,
  defaultValue: 1,
  control: { type: "number" },
});

/** Compile-only assertions for typed setting values. */
export const assertSettingsTypes = (settings: SettingsService): void => {
  const value: number = settings.get(count);
  settings.set(count, 2);
  void value;

  // @ts-expect-error Count accepts numbers only.
  settings.set(count, "two");
};
