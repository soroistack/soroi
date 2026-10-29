import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

interface AlertProps {
  tone?: "danger" | "info";
  children: ReactNode;
}

export function Alert({ tone = "danger", children }: AlertProps) {
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-control border px-3 py-2.5 text-sm",
        tone === "danger"
          ? "border-danger/35 bg-danger/10 text-danger"
          : "border-line-strong bg-raised/60 text-fg",
      )}
    >
      {children}
    </p>
  );
}
