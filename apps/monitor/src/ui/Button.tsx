import type { ComponentProps } from "react";
import type { ButtonVariantProps } from "~/ui/button-variants";
import { LoaderCircle } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";

export type ButtonProps = ComponentProps<"button"> &
  ButtonVariantProps & { loading?: boolean };

export function Button({
  variant,
  size,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" /> : null}
      {children}
    </button>
  );
}
