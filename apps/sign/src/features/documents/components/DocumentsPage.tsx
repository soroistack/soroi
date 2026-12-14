import { useState } from "react";
import { ListFilter, matchesText, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FileSignature } from "lucide-react";
import { UploadButton } from "~/features/documents/components/UploadButton";
import { formatDate, statusText } from "~/features/documents/format";
import { useTRPC } from "~/platform/trpc-client";

export function DocumentsPage() {
  const trpc = useTRPC();
  const { data: documents } = useSuspenseQuery(
    trpc.documents.list.queryOptions(),
  );
  const [query, setQuery] = useState("");
  const shown = documents.filter((doc) =>
    matchesText(
      query,
      doc.title,
      doc.fileName,
      ...doc.signers.map((row) => row.name),
    ),
  );
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-10">
      <PageHeader
        title="Documents"
        description="Upload a file, ask people to sign it with Smart-ID or an e-mail code, and send everyone the signed copy."
        actions={
          <>
            {documents.length > 0 ? (
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter documents"
              />
            ) : null}
            <UploadButton />
          </>
        }
      />
      {documents.length === 0 ? (
        <div className="bg-raised/60 rounded-panel text-fg-muted flex flex-col items-center gap-3 px-6 py-16 text-center">
          <FileSignature className="text-fg-subtle size-8" />
          <p>No documents yet. Upload a PDF, a Word file or any other file.</p>
          <p className="text-caption">
            In Soroi Docs and PDF, "Send to Sign" brings a file here too.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1">
          {shown.length === 0 ? (
            <li className="text-fg-subtle px-4 py-6 text-center text-sm">
              No document matches the filter.
            </li>
          ) : null}
          {shown.map((doc) => (
            <li key={doc.id}>
              <Link
                to="/d/$documentId"
                params={{ documentId: doc.id }}
                className="rounded-control hover:bg-raised/70 grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-0.5 px-4 py-3 transition-colors"
              >
                <span className="truncate font-medium">{doc.title}</span>
                <span
                  className={
                    doc.status === "signed"
                      ? "text-add text-caption font-medium"
                      : "text-fg-muted text-caption"
                  }
                >
                  {statusText(
                    doc.signed,
                    doc.signers.length,
                    doc.status === "signed",
                  )}
                </span>
                <span className="text-fg-subtle text-caption truncate">
                  {doc.signers.length > 0
                    ? doc.signers.map((row) => row.name).join(", ")
                    : doc.fileName}
                </span>
                <span className="text-fg-subtle text-caption">
                  {formatDate(doc.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
