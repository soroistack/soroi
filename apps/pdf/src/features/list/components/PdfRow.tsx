import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Download,
  FileText,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes } from "~/features/pdfs/pdf-names";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";
import { MenuItem } from "~/ui/MenuItem";
import { NameDialog } from "~/ui/NameDialog";
import { Popover } from "~/ui/Popover";

type Row = {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  updatedAt: Date;
};

export function PdfRow({ row, now }: { row: Row; now: Date }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries(trpc.pdfs.pathFilter());
  const rename = useMutation(
    trpc.pdfs.rename.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.pdfs.delete.mutationOptions({
      onSuccess: (gone) => {
        toast.success(`Deleted ${gone.name}.`);
        return refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <li className="group hover:bg-raised/50 rounded-control flex items-center gap-2 pr-2 transition-colors">
      <Link
        to="/p/$pdfId"
        params={{ pdfId: row.id }}
        className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3"
      >
        <FileText className="text-accent size-4 shrink-0" />
        <span className="group-hover:text-accent min-w-0 flex-1 truncate font-medium transition-colors">
          {row.name}
        </span>
        <span className="text-fg-subtle text-caption flex shrink-0 gap-4 tabular-nums">
          <span>
            {row.pageCount} {row.pageCount === 1 ? "page" : "pages"}
          </span>
          <span className="hidden w-16 text-right sm:inline">
            {formatBytes(row.size)}
          </span>
          <span className="w-20 text-right">
            {formatRelative(row.updatedAt, now)}
          </span>
        </span>
      </Link>
      <Popover
        label={`More for ${row.name}`}
        align="end"
        trigger={<MoreHorizontal />}
      >
        {(close) => (
          <>
            <a
              href={`/api/content/${row.id}?download`}
              role="menuitem"
              onClick={close}
              className="rounded-chip hover:bg-raised text-fg flex w-full items-center gap-2.5 px-2.5 py-1.5 text-sm [&_svg]:size-4"
            >
              <Download />
              Download
            </a>
            <MenuItem
              onClick={() => {
                close();
                setRenaming(true);
              }}
            >
              <Pencil />
              Rename
            </MenuItem>
            <MenuItem
              danger
              onClick={() => {
                if (!confirming) return setConfirming(true);
                close();
                setConfirming(false);
                remove.mutate({ id: row.id });
              }}
            >
              <Trash2 />
              {confirming ? "Delete for good?" : "Delete"}
            </MenuItem>
          </>
        )}
      </Popover>
      {renaming ? (
        <NameDialog
          title="Rename PDF"
          initial={row.name}
          action="Rename"
          onClose={() => setRenaming(false)}
          onDone={(name) => {
            setRenaming(false);
            rename.mutate({ id: row.id, name });
          }}
        />
      ) : null}
    </li>
  );
}
