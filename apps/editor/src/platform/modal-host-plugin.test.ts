import { expect, test } from "bun:test";
import { createPlatform, createPlugin } from "@ptl/platform-core";

import { modalHostPlugin, type ModalContribution } from "./modal-host-plugin";

const modal: ModalContribution = {
  id: "test.modal",
  title: "Test modal",
  component: () => null,
};

test("modal host opens registered plugin contributions", async () => {
  const contributor = createPlugin({
    id: "test.modal-contributor",
    dependencies: [modalHostPlugin] as const,
    setup({ dependencies, extensions }) {
      const host = dependencies.get(modalHostPlugin);
      extensions.contribute(host.modals, modal);
      return { expose: {} };
    },
  });
  const platform = createPlatform({ plugins: [contributor, modalHostPlugin] });
  await platform.start();
  const host = platform.plugins.get(modalHostPlugin);

  host.open(modal);
  expect(host.activeModalId.get()).toBe(modal.id);
  host.close();
  expect(host.activeModalId.get()).toBeUndefined();

  await platform.dispose();
});
