import type { ReactElement, ReactNode } from "react";
import { useId, useState } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Rich } from "~/features/i18n/components/Rich";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import {
  backdropClasses,
  DIALOG_WIDTHS,
  popupClasses,
} from "~/ui/dialog-classes";
import { Input } from "~/ui/Input";

interface ConfirmDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement;
  title: ReactNode;
  description?: ReactNode;
  // Plan details, e.g. what happens and the monthly price.
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  // The user must type this text before confirming, e.g. the server name.
  confirmText?: string;
  size?: keyof typeof DIALOG_WIDTHS;
  // The dialog closes when the promise resolves. It stays open if it rejects.
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "primary",
  confirmText,
  size = "sm",
  onConfirm,
}: ConfirmDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [typed, setTyped] = useState("");
  const inputId = useId();
  const isOpen = open ?? internalOpen;

  function setOpen(next: boolean) {
    if (!next) setTyped("");
    setInternalOpen(next);
    onOpenChange?.(next);
  }

  async function handleConfirm() {
    setPending(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setPending(false);
    }
  }

  const blocked = confirmText !== undefined && typed !== confirmText;

  return (
    <AlertDialog.Root
      open={isOpen}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      {trigger ? <AlertDialog.Trigger render={trigger} /> : null}
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={backdropClasses} />
        <AlertDialog.Popup className={cn(popupClasses, DIALOG_WIDTHS[size])}>
          <div className="flex flex-col gap-1.5">
            <AlertDialog.Title className="font-display text-lg font-medium tracking-tight">
              {title}
            </AlertDialog.Title>
            {description ? (
              <AlertDialog.Description className="text-fg-muted text-sm">
                {description}
              </AlertDialog.Description>
            ) : null}
          </div>
          {children}
          {confirmText !== undefined ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={inputId} className="text-fg-muted text-sm">
                <Rich
                  id="ui.confirmDialog.typeToConfirm"
                  values={{ text: confirmText }}
                  tags={{
                    code: (children) => (
                      <span className="text-fg font-mono select-all">
                        {children}
                      </span>
                    ),
                  }}
                />
              </label>
              <Input
                id={inputId}
                mono
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(event) => setTyped(event.currentTarget.value)}
              />
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Close
              disabled={pending}
              render={<Button variant="ghost" />}
            >
              {cancelLabel}
            </AlertDialog.Close>
            <Button
              variant={tone === "danger" ? "danger" : "primary"}
              loading={pending}
              disabled={blocked}
              onClick={() => void handleConfirm()}
            >
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
