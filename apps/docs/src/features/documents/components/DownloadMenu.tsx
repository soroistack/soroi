import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import { useState } from "react";
import {
  ChevronDown,
  Download,
  FileText,
  PenLine,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { MenuRow } from "~/features/editor/components/MenuRow";
import { Popover } from "~/ui/Popover";

export function DownloadMenu({
  getDocument,
}: {
  getDocument: () => { title: string; body: DocNode; pageSize: PageSize };
}) {
  const [busy, setBusy] = useState(false);

  async function docx() {
    setBusy(true);
    try {
      // The Word writer loads only when someone downloads.
      const { downloadDocx } =
        await import("~/features/documents/docx-download");
      await downloadDocx(getDocument());
    } catch (error) {
      console.error(error);
      toast.error("The .docx file could not be made. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sign() {
    // Opened before the first await: a window opened later counts as a pop-up.
    const tab = window.open("", "_blank");
    setBusy(true);
    try {
      const { sendToSign } = await import("~/features/documents/send-to-sign");
      await sendToSign(tab, getDocument());
    } catch (error) {
      tab?.close();
      console.error(error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Soroi Sign did not take the file.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Popover
      label="Download"
      align="end"
      disabled={busy}
      triggerClassName="text-caption px-2.5 font-medium"
      trigger={
        <>
          <Download />
          <span className="hidden lg:inline">
            {busy ? "Preparing…" : "Download"}
          </span>
          <ChevronDown className="size-3!" />
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col">
          <MenuRow
            onSelect={() => {
              close();
              void docx();
            }}
          >
            <FileText />
            Word (.docx)
          </MenuRow>
          <MenuRow
            onSelect={() => {
              close();
              window.print();
            }}
          >
            <Printer />
            PDF or print
          </MenuRow>
          <MenuRow
            onSelect={() => {
              close();
              void sign();
            }}
          >
            <PenLine />
            Send to Sign
          </MenuRow>
        </div>
      )}
    </Popover>
  );
}
