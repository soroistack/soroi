import type { ReactNode } from "react";
import type { Item, ListMode } from "~/features/browser/types";
import { Link } from "@tanstack/react-router";

const linkClasses =
  "group-hover:text-accent flex min-w-0 flex-1 items-center gap-3 py-2.5 outline-none transition-colors focus-visible:text-accent";

// A folder opens in the list, a file opens its preview page.
export function ItemLink({
  item,
  mode,
  children,
}: {
  item: Item;
  mode: ListMode;
  children: ReactNode;
}) {
  if (mode.kind === "link")
    return (
      <Link
        to="/s/$token"
        params={{ token: mode.token }}
        search={
          item.kind === "folder" ? { folder: item.id } : { file: item.id }
        }
        className={linkClasses}
      >
        {children}
      </Link>
    );
  return item.kind === "folder" ? (
    <Link
      to="/folder/$folderId"
      params={{ folderId: item.id }}
      className={linkClasses}
    >
      {children}
    </Link>
  ) : (
    <Link
      to="/file/$fileId"
      params={{ fileId: item.id }}
      className={linkClasses}
    >
      {children}
    </Link>
  );
}
