import type { ReactElement, ReactNode } from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import {
  backdropClasses,
  DIALOG_WIDTHS,
  popupClasses,
} from "~/ui/dialog-classes";

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // Element that opens the dialog, e.g. <Button>. Leave out when controlled.
  trigger?: ReactElement;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof DIALOG_WIDTHS;
  children?: ReactNode;
}

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  size = "md",
  children,
}: DialogProps) {
  const t = useT();
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={onOpenChange ? (next) => onOpenChange(next) : undefined}
    >
      {trigger ? <BaseDialog.Trigger render={trigger} /> : null}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={backdropClasses} />
        <BaseDialog.Popup className={cn(popupClasses, DIALOG_WIDTHS[size])}>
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
              aria-label={t("ui.dialog.close")}
              className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg -mt-1 -mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors"
            >
              <X className="size-4" />
            </BaseDialog.Close>
          </div>
          {children}
          {footer ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {footer}
            </div>
          ) : null}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
