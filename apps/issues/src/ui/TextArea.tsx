import type { TextareaHTMLAttributes } from "react";
import { inputClasses } from "~/ui/input-classes";

export function TextArea({
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full resize-y py-2.5 leading-6 ${inputClasses} ${className}`}
      {...rest}
    />
  );
}
