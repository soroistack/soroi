import type { ComponentProps } from "react";
import type { ButtonVariantProps } from "~/ui/button-variants";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { Spinner } from "~/ui/Spinner";

export type ButtonProps = ComponentProps<"button"> &
  ButtonVariantProps & {
    loading?: boolean;
  };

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
      {loading ? (
        <>
          <span className="absolute inset-0 grid place-items-center">
            <Spinner />
          </span>
          <span className="inline-flex items-center gap-2 opacity-0">
            {children}
          </span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
