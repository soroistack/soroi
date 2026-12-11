import type { Source } from "~/features/editor/editor-context";
import { useRef, useState } from "react";
import { Button, Modal } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { FileText, Upload } from "lucide-react";
import { toast } from "sonner";
import { pdfTitle } from "~/features/pdfs/pdf-names";
import { openPdfBytes, openPdfUrl } from "~/features/viewer/pdfjs";
import { useTRPC } from "~/platform/trpc-client";

// Merge: adds the pages of another PDF of the workspace, or of a PDF from the computer.
export function AddPagesDialog({
  currentId,
  onClose,
  onAdd,
}: {
  currentId: string;
  onClose: () => void;
  onAdd: (source: Source) => void;
}) {
  const trpc = useTRPC();
  const list = useQuery(trpc.pdfs.list.queryOptions());
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const others = (list.data?.pdfs ?? []).filter((row) => row.id !== currentId);

  async function add(open: () => Promise<Source>) {
    setBusy(true);
    try {
      onAdd(await open());
    } catch {
      toast.error(
        "This PDF does not open. It may be damaged or need a password.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Add pages from another PDF" onClose={onClose}>
      <p className="text-fg-muted text-sm">
        Its pages go after the selected page, or at the end. Save to keep them.
      </p>
      <ul className="-mx-2 flex max-h-80 flex-col overflow-y-auto">
        {list.isPending ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">Loading…</li>
        ) : null}
        {list.data && others.length === 0 ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">
            There are no other PDFs in this workspace yet.
          </li>
        ) : null}
        {others.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                add(async () => {
                  const doc = await openPdfUrl(`/api/content/${row.id}`);
                  const id = crypto.randomUUID();
                  return {
                    id,
                    key: id,
                    name: pdfTitle(row.name),
                    doc,
                    load: async () => (await doc.getData()).slice().buffer,
                  };
                })
              }
              className="rounded-control hover:bg-raised flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left disabled:opacity-50"
            >
              <FileText className="text-accent size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-sm">
                {row.name}
              </span>
              <span className="text-caption text-fg-subtle tabular-nums">
                {row.pageCount} {row.pageCount === 1 ? "page" : "pages"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <input
        ref={picker}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void add(async () => {
            const bytes = await file.arrayBuffer();
            const id = crypto.randomUUID();
            return {
              id,
              key: id,
              name: pdfTitle(file.name),
              doc: await openPdfBytes(bytes),
              load: async () => bytes,
            };
          });
        }}
      />
      <div className="flex justify-between gap-2">
        <Button disabled={busy} onClick={() => picker.current?.click()}>
          <Upload />
          From this computer
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
