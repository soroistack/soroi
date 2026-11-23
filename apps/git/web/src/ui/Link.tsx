import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { isLocal, navigate, prefetch } from "../app/router";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; navRow?: boolean };

// Link changes pages without a reload. It prefetches page data on hover.
export function Link({ href, navRow, onClick, onMouseEnter, ...rest }: Props) {
  const local = isLocal(href);
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (!local || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  }
  return (
    <a
      href={href}
      data-nav-row={navRow ? "" : undefined}
      onClick={handleClick}
      onMouseEnter={(e) => {
        onMouseEnter?.(e);
        if (local) prefetch(href);
      }}
      {...rest}
    />
  );
}
