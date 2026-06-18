import { createPlugin } from "./create-plugin";

const base = createPlugin({
  id: "base",
  setup() {
    return { expose: { value: 1 } };
  },
});

const feature = createPlugin({
  id: "feature",
  dependencies: [base] as const,
  setup({ dependencies }) {
    const baseApi = dependencies.get(base);
    return { expose: { value: baseApi.value + 1 } };
  },
});

/**
 * Compile-only assertions for dependency access and inferred public contracts.
 */
export const assertPluginTypes = (): void => {
  const pluginId: "base" = base.id;
  const value: number = feature.__public!.value;
  void pluginId;
  void value;

  // @ts-expect-error Plugin definitions are immutable.
  base.id = "other";
  // @ts-expect-error Only declared direct dependencies are accessible.
  feature.dependencies.includes(feature);
};
