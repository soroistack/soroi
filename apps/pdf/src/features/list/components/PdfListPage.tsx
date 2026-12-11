import { useRef, useState } from "react";
import { Button, PageHeader, cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { PdfRow } from "~/features/list/components/PdfRow";
import { useUpload } from "~/features/list/use-upload";
import { formatBytes } from "~/features/pdfs/pdf-names";
import { useTRPC } from "~/platform/trpc-client";

// The workspace's PDFs, newest change first. Drop PDFs anywhere on the page to add them.
export function PdfListPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.pdfs.list.queryOptions());
  const upload = useUpload();
  const picker = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const count = data.pdfs.length;

  return (
    <div
      className="relative flex flex-1 flex-col"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDropping(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(false);
        void upload([...event.dataTransfer.files]);
      }}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-10 sm:py-10">
        <PageHeader
          title="PDFs"
          description={
            count === 0
              ? null
              : `${count} ${count === 1 ? "PDF" : "PDFs"}, newest change first. ${formatBytes(data.usage.usedBytes)} of ${formatBytes(data.usage.quotaBytes)} used.`
          }
          actions={
            <Button variant="primary" onClick={() => picker.current?.click()}>
              <Upload />
              Upload PDFs
            </Button>
          }
        />
        <input
          ref={picker}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            void upload(files);
          }}
        />
        {count === 0 ? (
          <div className="rounded-panel bg-surface flex flex-col items-start gap-2 p-6">
            <p className="font-medium">Add your first PDF</p>
            <p className="text-fg-muted text-sm">
              Drop PDFs here or upload them. Read them, highlight and draw on
              them, fill in their forms and change their pages. Send one to
              Soroi Sign to collect signatures. Your own agent reads and changes
              them over MCP.
            </p>
          </div>
        ) : (
          <ul className="rounded-panel bg-surface flex flex-col p-1">
            {data.pdfs.map((row) => (
              <PdfRow key={row.id} row={row} now={data.now} />
            ))}
          </ul>
        )}
      </div>
      <div
        aria-hidden
        className={cn(
          "bg-accent/10 text-accent rounded-panel pointer-events-none absolute inset-2 flex items-center justify-center text-lg font-medium transition-opacity",
          dropping ? "opacity-100" : "opacity-0",
        )}
      >
        Drop PDFs to add them
      </div>
    </div>
  );
}
