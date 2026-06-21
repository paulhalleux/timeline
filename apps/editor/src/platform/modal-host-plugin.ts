import type { ComponentType } from "react";
import { createStore } from "@ptl/store";
import { createExtensionPoint, createPlugin } from "@ptl/platform-core";

/** Props supplied to content rendered inside the shared modal host. */
export interface ModalContentProps {
  readonly close: () => void;
}

/** React modal registered by an independent editor feature plugin. */
export interface ModalContribution {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly contentClassName?: string;
  readonly component: ComponentType<ModalContentProps>;
}

/** Modal content available to the editor-level host. */
export const editorModals = createExtensionPoint<ModalContribution>({
  id: "editor.modals",
  key: (modal) => modal.id,
  duplicates: "error",
});

/** Owns modal registration and the single active application-modal state. */
export const modalHostPlugin = createPlugin({
  id: "editor.modal-host",
  setup({ extensions, owner }) {
    extensions.register(editorModals);
    const activeModalId = owner.add(createStore<string | undefined>(undefined));
    const open = (modal: ModalContribution): void => {
      if (
        !extensions
          .select(editorModals)
          .get()
          .some((candidate) => candidate.id === modal.id)
      ) {
        throw new TypeError(`Modal "${modal.id}" is not registered`);
      }
      activeModalId.set(modal.id);
    };
    const close = (): void => activeModalId.set(undefined);
    return {
      expose: {
        modals: editorModals,
        activeModalId: activeModalId.readonly(),
        open,
        close,
      },
    };
  },
});
