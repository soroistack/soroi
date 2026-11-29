import type { ReactElement, ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { backdropClasses } from "./popup-classes";

interface SlideOverProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
}

export function SlideOver({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  children,
}: SlideOverProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange?.(next)}>
      {trigger ? <Dialog.Trigger render={trigger} /> : null}
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClasses} />
        <Dialog.Popup className="border-line bg-surface text-fg shadow-popup fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l transition-transform duration-300 ease-out outline-none data-ending-style:translate-x-full data-starting-style:translate-x-full">
          <div className="border-line flex items-start justify-between gap-4 border-b px-5 py-4">
            <div className="flex min-w-0 flex-col gap-1">
              <Dialog.Title className="text-lg font-semibold">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="text-fg-muted text-sm">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              aria-label="Close"
              className="text-fg-subtle hover:bg-muted hover:text-fg rounded-chip -mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer ? (
            <div className="border-line flex justify-end gap-2 border-t px-5 py-3.5">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
