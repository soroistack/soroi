import type { VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { LoaderCircle } from "lucide-react";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";
import { buttonVariants } from "./button-variants";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    icon?: LucideIcon;
    loading?: boolean;
    // Renders the button as a link through the provider's link component.
    href?: string;
  };

export function Button({
  variant,
  size,
  icon: Icon,
  loading,
  href,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  const content = (
    <>
      {loading ? (
        <LoaderCircle className="animate-spin" />
      ) : Icon ? (
        <Icon />
      ) : null}
      {children}
    </>
  );

  if (href && !disabled) {
    return (
      <AdminLink href={href} className={classes}>
        {content}
      </AdminLink>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      {...props}
    >
      {content}
    </button>
  );
}
