import { useQuery } from "@tanstack/react-query";
import { TEXT_PREVIEW_BYTES, formatBytes } from "~/features/nodes/file-types";

// Reads the first part of a text file with a Range request.
export function TextPreview({ src, size }: { src: string; size: number }) {
  const text = useQuery({
    queryKey: ["file-text", src],
    queryFn: async () => {
      const response = await fetch(src, {
        headers: { range: `bytes=0-${TEXT_PREVIEW_BYTES - 1}` },
      });
      if (!response.ok && response.status !== 206)
        throw new Error("Could not load the file.");
      return response.text();
    },
    staleTime: 0,
  });
  return (
    <div className="bg-surface rounded-panel flex min-h-0 flex-1 flex-col overflow-hidden">
      {text.isPending ? (
        <p className="text-fg-muted p-6 text-sm">Loading…</p>
      ) : text.isError ? (
        <p className="text-danger p-6 text-sm">{text.error.message}</p>
      ) : (
        <pre className="min-h-0 flex-1 overflow-auto p-6 font-mono text-sm leading-relaxed whitespace-pre-wrap">
          {text.data}
        </pre>
      )}
      {size > TEXT_PREVIEW_BYTES ? (
        <p className="text-fg-subtle text-caption bg-raised/40 px-6 py-2">
          Showing the first {formatBytes(TEXT_PREVIEW_BYTES)} of{" "}
          {formatBytes(size)}. Download the file for the rest.
        </p>
      ) : null}
    </div>
  );
}
