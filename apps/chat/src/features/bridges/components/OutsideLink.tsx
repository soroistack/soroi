import type { ReactNode } from "react";

export function OutsideLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent hover:text-fg transition-colors duration-150"
    >
      {children}
    </a>
  );
}
