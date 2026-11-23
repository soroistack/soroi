import type { InputHTMLAttributes } from "react";
import { inputClasses } from "./inputClasses";

export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`h-10 w-full ${inputClasses} ${className}`} {...rest} />;
}
