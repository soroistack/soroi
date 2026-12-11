import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { uploadPdf } from "~/features/editor/save-pdf";
import { useTRPC } from "~/platform/trpc-client";

const isPdf = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

/** Uploads PDFs one after another, with a toast for each. Other files are skipped. */
export function useUpload() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return async (files: File[]) => {
    const pdfs = files.filter(isPdf);
    if (pdfs.length < files.length)
      toast.warning(
        "Only PDF files can be added here. The other files were skipped.",
      );
    for (const file of pdfs) {
      const id = toast.loading(`Uploading ${file.name}…`);
      try {
        const saved = await uploadPdf(file, { name: file.name });
        toast.success(`Added ${saved.name}, ${saved.pageCount} pages.`, { id });
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "The upload failed.",
          { id },
        );
      }
      await queryClient.invalidateQueries(trpc.pdfs.list.pathFilter());
    }
  };
}
