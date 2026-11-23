import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md" };

const variants = {
  primary: "bg-accent text-accent-fg hover:brightness-110 border-transparent",
  secondary: "bg-panel text-fg border-line-strong hover:bg-hover",
  danger: "bg-panel text-del border-line-strong hover:bg-del-bg",
  ghost: "bg-transparent text-muted border-transparent hover:bg-hover hover:text-fg",
};

export function Button({ variant = "secondary", size = "md", className = "", ...rest }: Props) {
  const sizing = size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm";
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none ${sizing} ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
