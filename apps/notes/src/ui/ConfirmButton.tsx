import type { ReactNode } from "react";
import type { ButtonProps } from "~/ui/Button";
import { useState } from "react";
import { Button } from "~/ui/Button";

// The first click arms the button, the second one runs the action. Leaving the button disarms it.
export function ConfirmButton({
  onConfirm,
  confirmLabel,
  children,
  ...props
}: Omit<ButtonProps, "onClick"> & {
  onConfirm: () => void;
  confirmLabel: ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <Button
      {...props}
      variant={armed ? "danger" : props.variant}
      onMouseLeave={() => setArmed(false)}
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? confirmLabel : children}
    </Button>
  );
}
