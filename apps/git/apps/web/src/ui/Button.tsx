import type { ButtonHTMLAttributes } from "react";
import type { ButtonSize, ButtonVariant } from "~/ui/button-classes";
import { buttonClasses } from "~/ui/button-classes";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...rest
}: Props) {
  return (
    <button
      className={`${buttonClasses(variant, size)} ${className}`}
      {...rest}
    />
  );
}
