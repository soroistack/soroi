import type { ReactNode } from "react";

// A page link in the text. It jumps to the sheet it names, and a thread runs there.
export function TrailLink({
  to,
  children,
}: {
  to: string;
  children: ReactNode;
}) {
  return (
    <a href={`#${to}`} data-link={to} data-exit="down" className="trail-link">
      {children}
    </a>
  );
}
