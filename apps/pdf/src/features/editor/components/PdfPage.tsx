import { useEffect } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Editor } from "~/features/editor/components/Editor";
import { openPdfUrl } from "~/features/viewer/pdfjs";
import { useTRPC } from "~/platform/trpc-client";

// Opens the PDF with pdf.js in the browser. A save gives the file a new updatedAt, which opens the
// new file in a fresh editor.
export function PdfPage({ id }: { id: string }) {
  const trpc = useTRPC();
  const { data: pdf } = useSuspenseQuery(trpc.pdfs.get.queryOptions({ id }));
  const version = pdf.updatedAt.getTime();
  const doc = useQuery({
    queryKey: ["pdf-doc", id, version],
    queryFn: () => openPdfUrl(`/api/content/${id}?v=${version}`),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  // pdf.js keeps a worker and the file's bytes until the document is destroyed.
  useEffect(() => {
    const opened = doc.data;
    return () => void opened?.loadingTask.destroy();
  }, [doc.data]);

  if (doc.isError)
    return (
      <p className="text-fg-muted m-auto max-w-md p-6 text-center text-sm">
        This PDF does not open. It may be damaged, or it may need a password.
      </p>
    );
  if (!doc.data)
    return (
      <p className="text-fg-subtle m-auto p-6 text-sm" aria-live="polite">
        Opening {pdf.name}…
      </p>
    );
  return <Editor key={`${id}:${version}`} pdf={pdf} doc={doc.data} />;
}
