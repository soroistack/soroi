import type { ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import {
  backdropClasses,
  DIALOG_WIDTHS,
  dialogClasses,
} from "~/ui/dialog-classes";
import { Icon } from "~/ui/Icon";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  size?: keyof typeof DIALOG_WIDTHS;
  children?: ReactNode;
}) {
  return (
    <BaseDialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={backdropClasses} />
        <BaseDialog.Popup className={`${dialogClasses} ${DIALOG_WIDTHS[size]}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <BaseDialog.Title className="font-display text-lg font-medium tracking-tight">
                {title}
              </BaseDialog.Title>
              {description ? (
                <BaseDialog.Description className="text-fg-muted text-sm">
                  {description}
                </BaseDialog.Description>
              ) : null}
            </div>
            <BaseDialog.Close
              aria-label="Close"
              className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg -mt-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors"
            >
              <Icon name="cross" />
            </BaseDialog.Close>
          </div>
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
