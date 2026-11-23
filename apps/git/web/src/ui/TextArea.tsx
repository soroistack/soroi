import type { TextareaHTMLAttributes } from "react";

export function TextArea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`block min-h-20 w-full rounded-md border border-line-strong bg-panel px-2.5 py-2 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none ${className}`}
      {...rest}
    />
  );
}
