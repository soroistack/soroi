import { buttonVariants } from "@soroi/ui";
import { Download } from "lucide-react";
import { downloadUrl } from "~/features/documents/format";

// The files every party can take away. Both pages show them.
export function DownloadLinks({
  documentId,
  token,
  hasSmartId,
  anySigned,
}: {
  documentId: string;
  token?: string;
  hasSmartId: boolean;
  anySigned: boolean;
}) {
  const link = buttonVariants({ variant: "secondary", size: "sm" });
  return (
    <div className="flex flex-wrap gap-2">
      {hasSmartId ? (
        <a href={downloadUrl(documentId, "asice", token)} className={link}>
          <Download />
          Signed file (.asice)
        </a>
      ) : null}
      {anySigned ? (
        <a href={downloadUrl(documentId, "report", token)} className={link}>
          <Download />
          Signature report
        </a>
      ) : null}
      <a href={downloadUrl(documentId, "file", token)} className={link}>
        <Download />
        Original file
      </a>
    </div>
  );
}
