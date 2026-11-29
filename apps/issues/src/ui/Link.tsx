import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { useRouter } from "@tanstack/react-router";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

function isLocal(href: string) {
  return href.startsWith("/") && !href.startsWith("//");
}

// A plain anchor that changes pages through the router and preloads the page data on hover.
export function Link({ href, onClick, onMouseEnter, ...rest }: Props) {
  const router = useRouter();
  const local = isLocal(href);
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (
      !local ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    void router.navigate({ href });
  }
  return (
    <a
      href={href}
      onClick={handleClick}
      onMouseEnter={(e) => {
        onMouseEnter?.(e);
        // preloadRoute takes no href, but a path in `to` resolves the same way.
        if (local)
          router.preloadRoute({ to: href as "/" }).catch(() => undefined);
      }}
      {...rest}
    />
  );
}
