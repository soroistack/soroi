import type { ReactNode } from "react";

export function Button({
  children,
  variant = "primary",
  wide = false,
}: {
  children: ReactNode;
  variant?: "primary" | "quiet";
  wide?: boolean;
}) {
  const look =
    variant === "primary"
      ? "bg-crust-900 text-crust-50 hover:bg-crust-700"
      : "bg-crust-100 text-crust-900 hover:bg-crust-200";
  return (
    <button
      className={`${look} ${wide ? "w-full" : ""} inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors`}
    >
      {children}
    </button>
  );
}
