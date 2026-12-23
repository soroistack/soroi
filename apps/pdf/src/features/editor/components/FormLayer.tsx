import type { Annotation } from "~/features/editor/form-annotations";
import type { PDFPageProxy, PageViewport } from "~/features/viewer/pdfjs";
import { useQuery } from "@tanstack/react-query";
import { FormField } from "~/features/editor/components/FormField";
import { PdfNote } from "~/features/editor/components/PdfNote";
import { boxOf } from "~/features/editor/form-annotations";

// The form fields of a page as inputs, and the notes the PDF already has.
export function FormLayer({
  page,
  cacheKey,
  viewport,
  visible,
}: {
  page: PDFPageProxy;
  // Unique per page of an opened document. A query key cannot hold the pdf.js page itself.
  cacheKey: string;
  viewport: PageViewport;
  visible: boolean;
}) {
  const annotations = useQuery({
    queryKey: ["pdf-annotations", cacheKey],
    queryFn: async () => (await page.getAnnotations()) as Annotation[],
    staleTime: Infinity,
    enabled: visible,
  });
  if (!annotations.data) return null;
  return (
    <>
      {annotations.data.map((annotation) => {
        if (annotation.hidden) return null;
        if (annotation.subtype === "Text" && annotation.contentsObj?.str)
          return (
            <PdfNote
              key={annotation.id}
              text={annotation.contentsObj.str}
              box={boxOf(viewport, annotation.rect)}
              pageWidth={viewport.width}
            />
          );
        if (
          annotation.subtype !== "Widget" ||
          !annotation.fieldName ||
          annotation.pushButton ||
          annotation.fieldType === "Sig"
        )
          return null;
        return (
          <FormField
            key={annotation.id}
            annotation={annotation}
            box={boxOf(viewport, annotation.rect)}
          />
        );
      })}
    </>
  );
}
