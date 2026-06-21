import { usePlatform } from "@ptl/platform-react";
import { useStore } from "@ptl/store/react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, cn } from "@ptl/ui";

import { modalHostPlugin } from "@/platform/modal-host-plugin";

/** Renders the active modal contributed through the editor platform. */
export const ModalHost = () => {
  const platform = usePlatform();
  const host = platform.plugins.get(modalHostPlugin);
  const activeModalId = useStore(host.activeModalId);
  const modals = useStore(platform.extensions.select(host.modals));
  const modal = modals.find((candidate) => candidate.id === activeModalId);
  const Content = modal?.component;

  return (
    <Dialog open={modal !== undefined} onOpenChange={(open) => !open && host.close()}>
      {modal && Content ? (
        <DialogContent
          className={cn(
            "max-h-[calc(100vh-2rem)] w-[min(760px,calc(100vw-2rem))] max-w-none grid-rows-[auto_1fr] gap-0 overflow-hidden p-0 sm:max-w-none",
            modal.contentClassName,
          )}
        >
          <DialogHeader className="border-b px-5 py-4">
            <DialogTitle>{modal.title}</DialogTitle>
            {modal.description ? <DialogDescription>{modal.description}</DialogDescription> : null}
          </DialogHeader>
          <Content close={host.close} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
};
