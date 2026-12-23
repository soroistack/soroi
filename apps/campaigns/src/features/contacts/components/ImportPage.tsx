import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { toast } from "sonner";
import { ImportForm } from "~/features/contacts/components/ImportForm";
import { decodeCsv, parseCsv } from "~/features/contacts/csv";
import { Page } from "~/ui/Page";

const MAX_ROWS = 50_000;

export function ImportPage() {
  const [table, setTable] = useState<string[][] | null>(null);
  const [fileId, setFileId] = useState("");

  async function read(file: File | undefined) {
    if (!file) return;
    const rows = parseCsv(decodeCsv(await file.arrayBuffer()));
    if (rows.length < 2) {
      toast.error(
        "The file has no people in it. The first line must name the columns.",
      );
      return;
    }
    if (rows.length > MAX_ROWS) {
      toast.error("One file takes at most 50,000 people. Split it in two.");
      return;
    }
    setTable(rows);
    setFileId(`${file.name} ${file.lastModified}`);
  }

  return (
    <Page
      title="Import contacts"
      description="A CSV file with one person on a line, and the names of the columns on the first line. People you have already are filled in, never doubled."
    >
      <input
        type="file"
        accept=".csv,.txt,text/csv"
        aria-label="CSV file"
        onChange={(event) => void read(event.target.files?.[0])}
        className={cn(
          inputClasses,
          "file:bg-accent file:text-accent-ink file:rounded-chip h-auto cursor-pointer p-2 file:mr-3 file:cursor-pointer file:px-3 file:py-1.5 file:text-sm file:font-medium",
        )}
      />
      {table ? <ImportForm key={fileId} table={table} /> : null}
    </Page>
  );
}
