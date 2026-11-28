import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface CardProps {
  title?: ReactNode;
  // At the right of the title, e.g. <Button variant="link">Add note</Button>.
  action?: ReactNode;
  footer?: ReactNode;
  // Removes the body padding, for lists and tables that run edge to edge.
  flush?: boolean;
  children?: ReactNode;
  className?: string;
}

export function Card({
  title,
  action,
  footer,
  flush,
  children,
  className,
}: CardProps) {
  return (
    <section
      className={cn(
        "border-line bg-surface rounded-card flex min-w-0 flex-col border",
        className,
      )}
    >
      {title || action ? (
        <header className="border-line flex min-h-14 items-center justify-between gap-4 border-b px-5">
          {title ? <h2 className="font-semibold">{title}</h2> : <span />}
          {action}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1", !flush && "p-4 sm:p-5")}>{children}</div>
      {footer ? (
        <footer className="border-line border-t px-5 py-3.5 text-sm">
          {footer}
        </footer>
      ) : null}
    </section>
  );
}
