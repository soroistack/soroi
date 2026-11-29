import type { ReactElement, ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "../theme/class-names";
import { backdropClasses } from "./popup-classes";

const widths = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
} as const;

interface ModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Element that opens the modal. Leave out when controlled.
  trigger?: ReactElement;
  title: ReactNode;
  description?: ReactNode;
  // Buttons at the bottom right. Put the primary action last.
  footer?: ReactNode;
  size?: keyof typeof widths;
  children?: ReactNode;
}

export function Modal({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  size = "md",
  children,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange?.(next)}>
      {trigger ? <Dialog.Trigger render={trigger} /> : null}
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClasses} />
        <Dialog.Popup
          className={cn(
            "border-line bg-surface text-fg rounded-card shadow-popup fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-1/2 flex-col overflow-hidden border transition-[scale,opacity] duration-200 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
            widths[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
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
              className="text-fg-subtle hover:bg-muted hover:text-fg rounded-chip -mt-1 -mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center"
            >
              <X className="size-4" />
            </Dialog.Close>
          </div>
          {children ? (
            <div className="overflow-y-auto px-5 py-4">{children}</div>
          ) : (
            <div className="h-4" />
          )}
          {footer ? (
            <div className="border-line bg-canvas flex flex-col-reverse gap-2 border-t px-5 py-3.5 sm:flex-row sm:justify-end">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
