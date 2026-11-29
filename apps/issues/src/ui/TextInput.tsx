import type { InputHTMLAttributes } from "react";
import { inputClasses } from "~/ui/input-classes";

export function TextInput({
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input className={`h-10 w-full ${inputClasses} ${className}`} {...rest} />
  );
}
