import type { Item, ListMode } from "~/features/browser/types";
import { Download, MoreHorizontal, Pencil, Share2, Trash2 } from "lucide-react";
import { download } from "~/features/browser/download";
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
  return (
    <Popover
      label={`Actions for ${item.name}`}
      align="end"
      trigger={<MoreHorizontal />}
      triggerClassName="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
    >
      {(close) => (
        <>
          <MenuItem
            onClick={() => {
              close();
              download([item], mode);
            }}
          >
            <Download />
            {item.kind === "folder" ? "Download as zip" : "Download"}
          </MenuItem>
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
