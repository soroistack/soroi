import type { TextareaHTMLAttributes } from "react";
import { inputClasses } from "./inputClasses";

export function TextArea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`block min-h-20 w-full py-2.5 leading-6 ${inputClasses} ${className}`} {...rest} />;
}
