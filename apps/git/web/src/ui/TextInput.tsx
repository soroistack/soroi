import type { InputHTMLAttributes } from "react";

export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-8 w-full rounded-md border border-line-strong bg-panel px-2.5 text-sm text-fg placeholder:text-faint focus:border-accent focus:outline-none ${className}`}
      {...rest}
    />
  );
}
