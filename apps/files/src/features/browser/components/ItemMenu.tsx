import type { Item, ListMode } from "~/features/browser/types";
import { Download, MoreHorizontal, Pencil, Share2, Trash2 } from "lucide-react";
import { contentUrl } from "~/features/browser/content-url";
import { MenuItem } from "~/ui/MenuItem";
import { Popover } from "~/ui/Popover";

export function ItemMenu({
  item,
  mode,
  canRename,
  canTrash,
  canShare,
  onRename,
  onShare,
  onTrash,
}: {
  item: Item;
  mode: ListMode;
  canRename: boolean;
  canTrash: boolean;
  canShare: boolean;
  onRename: () => void;
  onShare: () => void;
  onTrash: () => void;
}) {
  const hasDownload = item.kind === "file";
  if (!hasDownload && !canRename && !canTrash && !canShare) return null;
  return (
    <Popover
      label={`Actions for ${item.name}`}
      align="end"
      trigger={<MoreHorizontal />}
      triggerClassName="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
    >
      {(close) => (
        <>
          {hasDownload ? (
            <MenuItem
              onClick={() => {
                close();
                window.location.assign(contentUrl(item.id, mode, true));
              }}
            >
              <Download />
              Download
            </MenuItem>
          ) : null}
          {canShare ? (
            <MenuItem
              onClick={() => {
                close();
                onShare();
              }}
            >
              <Share2 />
              Share
            </MenuItem>
          ) : null}
          {canRename ? (
            <MenuItem
              onClick={() => {
                close();
                onRename();
              }}
            >
              <Pencil />
              Rename
            </MenuItem>
          ) : null}
          {canTrash ? (
            <MenuItem
              danger
              onClick={() => {
                close();
                onTrash();
              }}
            >
              <Trash2 />
              Move to trash
            </MenuItem>
          ) : null}
        </>
      )}
    </Popover>
  );
}
